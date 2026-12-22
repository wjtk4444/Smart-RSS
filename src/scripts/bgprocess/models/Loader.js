/**
 * @module BgProcess
 * @submodule models/Loader
 */
define(['backbone', 'modules/RSSParser', 'modules/Animation', '../../libs/favicon', 'models/FeedLoader'], function (BB, RSSParser, animation, Favicon, FeedLoader) {
    /**
     * Pause between two requests to the same website
     */
    const HOST_DELAY = 500;

    /**
     * How long to wait before consecutive retries after temporary error
     */
    const RETRY_DELAYS = [15 * 1000, 60 * 1000, 4 * 60 * 1000];

    /**
     * Updates feeds and keeps info about progress
     * @class Loader
     * @constructor
     * @extends Backbone.Model
     */
    return class Loader {
        connected(port) {
            this.ports.add(port);
            port.onDisconnect.addListener(() => {
                this.ports.delete(port);
            });
            if (this.loading) {
                port.postMessage({key: 'maxSources', value: this.maxSources});
                port.postMessage({key: 'loaded', value: this.loaded});
                port.postMessage({key: 'loading', value: this.loading});
            }
        }

        notify(key, value) {
            this.ports.forEach((port) => {
                port.postMessage({key: key, value: value});
            });
        }


        get loading() {
            return this._loading;
        }

        get loaded() {
            return this._loaded;
        }

        get maxSources() {
            return this._maxSources;
        }


        set loading(value) {
            this._loading = value;
            this.notify('loading', value);
        }

        set maxSources(value) {
            this._maxSources = value;
            this.notify('maxSources', value);
        }

        set loaded(value) {
            this._loaded = value;
            this.notify('loaded', value);
        }

        constructor() {
            this.ports = new Set();
            chrome.runtime.onConnect.addListener(this.connected.bind(this));
            this._maxSources = 0;
            this._loaded = 0;
            this._loading = false;
            this.sourcesToLoad = [];
            this.sourcesLoading = [];
            this.itemsDownloaded = false;
            this.loaders = [];
            this.hostDelay = HOST_DELAY;
            this.retryDelays = RETRY_DELAYS;
            // time when the next request to given host is allowed, Infinity while there is one in progress
            this.hosts = new Map();
            // planned retries by id of the source: {count, timeout}
            this.retries = new Map();
        }

        /**
         * Adds sources to the queue, each of them is there only once
         * @param sourcesToAdd {Array} sources
         * @param first {Boolean} load them before everything that is already waiting
         */
        addSources(sourcesToAdd, first = false) {
            const added = [...new Set(sourcesToAdd)].filter((source) => {
                return first || !(this.sourcesToLoad.includes(source) || this.sourcesLoading.includes(source));
            });
            const waiting = this.sourcesToLoad.filter((source) => !added.includes(source));
            const newCount = added.length + waiting.length - this.sourcesToLoad.length;
            this.sourcesToLoad = first ? [...added, ...waiting] : [...waiting, ...added];
            if (newCount) {
                this.maxSources = this.maxSources + newCount;
            }
        }

        abortDownloading() {
            this.sourcesToLoad = [];
            this.retries.forEach((retry) => clearTimeout(retry.timeout));
            this.retries.clear();
            this.loaders.forEach((loader) => {
                loader.abort();
            });
            this.loaders = [];
            this.sourcesLoading = [];
            this.hosts.clear();
            this.workersFinished();
        }

        startDownloading() {
            if (!this.sourcesToLoad.length) {
                return;
            }
            this.loading = true;
            animation.start();
            const workers = Math.min(settings.get('concurrentDownloads') - this.loaders.length, this.sourcesToLoad.length);
            for (let i = 0; i < workers; i++) {
                const feedLoader = new FeedLoader(this);
                this.loaders.push(feedLoader);
                feedLoader.downloadNext();
            }
        }

        /**
         * Downloads feeds chosen by user, they don't wait for the ones that are updated automatically
         * @param sourcesToDownload {Source|Folder|Array}
         */
        download(sourcesToDownload) {
            if (!sourcesToDownload) {
                return;
            }
            const chosen = [].concat(sourcesToDownload).flatMap((source) => {
                return source instanceof Folder ? sources.where({folderID: source.id}) : source;
            });
            this.addSources(chosen.filter((source) => source instanceof Source), true);
            this.startDownloading();
        }

        /**
         * Takes from the queue first source which website may be asked right now
         * @return {Source|undefined}
         */
        takeSource() {
            const index = this.sourcesToLoad.findIndex((source) => {
                return !this.sourcesLoading.includes(source) && (this.hosts.get(FeedLoader.getHost(source)) || 0) <= Date.now();
            });
            if (index === -1) {
                return;
            }
            const [source] = this.sourcesToLoad.splice(index, 1);
            this.sourcesLoading.push(source);
            this.hosts.set(FeedLoader.getHost(source), Infinity);
            return source;
        }

        /**
         * Allows next request to the host, but not immediately
         * @param host {String}
         */
        releaseHost(host) {
            this.hosts.set(host, Date.now() + this.hostDelay);
        }

        /**
         * Tells which retry is being started, 0 for regular update. Regular update replaces planned retry.
         * @param source {Source}
         * @return {Number}
         */
        startAttempt(source) {
            const retry = this.retries.get(source.id);
            if (!retry) {
                return 0;
            }
            clearTimeout(retry.timeout);
            this.retries.delete(source.id);
            return retry.started ? retry.count : 0;
        }

        /**
         * Plans another attempt to load source after temporary error
         * @param source {Source}
         * @param previousRetries {Number} how many times it was already repeated
         * @param minDelay {Number} delay requested by the server, in ms
         */
        planRetry(source, previousRetries, minDelay = 0) {
            const delay = this.retryDelays[previousRetries];
            if (delay === undefined || minDelay > Math.max(...this.retryDelays)) {
                return;
            }
            const retry = {count: previousRetries + 1, started: false};
            retry.timeout = setTimeout(() => {
                if (sources.get(source.id) !== source) {
                    this.retries.delete(source.id);
                    return;
                }
                retry.started = true;
                this.addSources([source]);
                this.startDownloading();
            }, Math.max(delay, minDelay));
            this.retries.set(source.id, retry);
        }

        downloadAll(force) {
            let sourcesArr = sources.toArray();
            if (!force) {
                let globalUpdateFrequency = settings.get('updateFrequency');
                sourcesArr = sourcesArr.filter(function (source) {
                    let sourceUpdateFrequency = source.get('updateEvery');
                    if (sourceUpdateFrequency === 0) {
                        return false;
                    }
                    let updateFrequency = sourceUpdateFrequency > 0 ? sourceUpdateFrequency : globalUpdateFrequency;
                    if (updateFrequency === 0) {
                        return false;
                    }
                    const lastChecked = source.get('lastChecked');
                    if (!lastChecked) {
                        return true;
                    }
                    const multiplier = source.getDelayMultiplier();
                    const finalFrequency = Math.min(updateFrequency * 60 * 1000 * multiplier, 7 * 24 * 60 * 60 * 1000) - 60 * 1000;
                    // reduce by a minute to not delay loading by extra minute if new load starts early
                    return lastChecked <= Date.now() - finalFrequency;
                });
            }
            // no sources to load yet
            if (sourcesArr.length === 0) {
                return;
            }
            // add sources to list
            this.addSources(sourcesArr);
            this.startDownloading();
        }

        playNotificationSound() {
            let audio;
            if (!settings.get('useSound') || settings.get('useSound') === ':user') {
                audio = new Audio(settings.get('defaultSound'));
            } else if (settings.get('useSound') === ':none') {
                audio = false;
            } else {
                audio = new Audio('/sounds/' + settings.get('useSound') + '.ogg');
            }
            if (audio) {
                audio.volume = parseFloat(settings.get('soundVolume'));
                audio.play();
            }
        }

        workerFinished(worker) {
            const loaderIndex = this.loaders.indexOf(worker);
            if (loaderIndex > -1) {
                this.loaders.splice(loaderIndex, 1);
            }
            if (this.loaders.length > 0) {
                return;
            }
            this.workersFinished();
        }

        workersFinished() {
            // IF DOWNLOADING FINISHED, DELETE ITEMS WITH DELETED SOURCE (should not really happen)
            const sourceIDs = sources.pluck('id');
            let foundSome = false;
            items.toArray()
                .forEach((item) => {
                    if (sourceIDs.indexOf(item.get('sourceID')) === -1) {
                        item.destroy();
                        foundSome = true;
                    }
                });
            if (foundSome) {
                info.refreshSpecialCounters();
            }
            if (this.itemsDownloaded && settings.get('soundNotifications')) {
                this.playNotificationSound();
            }
            this.maxSources = 0;
            this.loaded = 0;
            this.loading = false;
            this.itemsDownloaded = false;
            animation.stop();
        }

        sourceLoaded(model) {
            this.loaded++;
            const modelIndex = this.sourcesLoading.indexOf(model);
            if (modelIndex > -1) {
                this.sourcesLoading.splice(modelIndex, 1);
            }
        }
    };
});
