/**
 * @module BgProcess
 * @submodule models/FeedLoader
 */
define(['modules/RSSParser', '../../libs/favicon', 'sites/index'], function (RSSParser, Favicon, sites) {
    /**
     * How long to remember that article was removed
     */
    const REMOVED_ITEMS_RETENTION = 365 * 24 * 60 * 60 * 1000;

    return class FeedLoader {
        constructor(loader) {
            this.loader = loader;
            this.request = new XMLHttpRequest();
            this.request.timeout = 1000 * 15; // TODO: make configurable
            this.request.onload = this.onLoad.bind(this);
            this.request.onerror = this.onError.bind(this);
            this.request.ontimeout = this.onTimeout.bind(this);
            this.request.onabort = this.onAbort.bind(this);
        }

        onAbort() {
            this.model.save({isLoading: false});
        }

        onLoad() {
            if (this.request.status >= 400) {
                return this.onFeedProcessed(false, true, `HTTP ${this.request.status}`);
            }
            let parsedData = [];
            const proxy = this.model.get('proxyThroughFeedly');
            if (proxy) {
                const response = JSON.parse(this.request.responseText);
                response.items.forEach((item) => {
                    let canonical = item.canonical ? item.canonical[0] : item.alternate[0];
                    parsedData.push({
                        id: item.originId,
                        title: item.title,
                        url: canonical.href,
                        date: item.updated ? item.updated : (item.published ? item.published : Date.now()),
                        author: item.author ? item.author : '',
                        content: item.content ? item.content.content : item.summary.content,
                        sourceID: this.model.get('id'),
                        dateCreated: Date.now()
                    });
                });
            } else {
                const response = this.request.responseText.trim();
                const data = new DOMParser().parseFromString(response, 'text/xml');
                const error = data.querySelector('parsererror');
                if (error) {
                    // TODO: save error for later review
                    console.log(error.outerHTML);
                    console.log('Failed load source: ' + this.model.get('url') + (proxy ? 'using Feedly proxy' : ''));
                    return this.onFeedProcessed(false, true, 'XML');
                }
                try {
                    const parser = new RSSParser(data, this.model);

                    parsedData = parser.parse();
                } catch (e) {
                    parsedData = [];
                }
            }
            let hasNew = false;
            let createdNo = 0;
            let lastArticle = this.model.get('lastArticle');
            const currentItems = items.where({
                sourceID: this.model.get('id')
            });
            const earliestDate = Math.min(0, ...currentItems.map((item) => {
                return item.get('date');
            }));

            const queries = settings.get('queries');
            RegExp.escape = function (text) {
                return String(text).replace(/[\-\[\]\/{}()*+?.\\^$|]/g, '\\$&');
            };

            parsedData.forEach((item) => {
                const knownId = [item.id, ...(item.oldIds || [])].find((id) => items.get(id));
                const existingItem = knownId && items.get(knownId);
                delete item.oldIds;
                if (existingItem) {
                    item.id = existingItem.id;
                }
                if (!existingItem) {
                    if (earliestDate > item.date) {
                        return;
                    }
                    hasNew = true;
                    item.pinned = queries.some((query) => {
                            query = query.trim();
                            if (query === '') {
                                return false;
                            }
                            let searchInContent = false;
                            if (query[0] && query[0] === ':') {
                                query = query.replace(/^:/, '', query);
                                searchInContent = true;
                            }
                            if (query === '') {
                                return false;
                            }
                            const expression = new RegExp(RegExp.escape(query), 'i');


                            const cleanedTitle = item.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                            const cleanedAuthor = item.author.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                            const cleanedContent = searchInContent ? item.content.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : '';
                            return (expression.test(cleanedTitle) || expression.test(cleanedAuthor) || (searchInContent && expression.test(cleanedContent)));
                        }
                    );


                    items.create(item, {
                        sort: false
                    });
                    lastArticle = Math.max(lastArticle, item.date);
                    createdNo++;
                    return;
                }

                if (existingItem.get('deleted')) {
                    return;
                }

                const titleChanged = existingItem.get('title').trim() !== item.title.trim();
                const contentChanged = existingItem.get('content') !== item.content;
                if (item.siteData && existingItem.get('siteData') !== item.siteData) {
                    existingItem.save({site: item.site, siteData: item.siteData});
                }
                if (!titleChanged && !contentChanged && existingItem.get('author') === item.author) {
                    return;
                }

                const changes = {
                    content: item.content,
                    title: item.title,
                    author: item.author,
                    enclosure: item.enclosure
                };
                if (contentChanged) {
                    changes.parsedContent = {};
                }
                // article most likely got an update
                const site = sites.get(item.site);
                if (titleChanged && !(site && site.keepsRead)) {
                    changes.date = item.date;
                    changes.unread = true;
                    changes.visited = false;
                    changes.details = '';
                }
                existingItem.save(changes);
            });
            this.model.set('lastArticle', lastArticle);
            items.sort({
                silent: true
            });
            if (hasNew) {
                items.trigger('search');
                loader.itemsDownloaded = true;
                // remove old deleted content
                const fetchedIDs = parsedData.map((item) => {
                    return item.id;
                });
                if (fetchedIDs.length > 0) {
                    items.where({
                        sourceID: this.model.get('id'),
                        deleted: true
                    }).forEach((item) => {
                        if (fetchedIDs.includes(item.id)) {
                            return;
                        }
                        // articles may come back to the feed, e.g. when some newer video gets removed from the channel
                        const lastSeen = Math.max(item.get('dateCreated'), item.get('date'));
                        if (Date.now() - lastSeen < REMOVED_ITEMS_RETENTION) {
                            return;
                        }
                        item.destroy();
                    });
                }
            }

            const countAll = items.where({
                sourceID: this.model.get('id'),
                trashed: false
            })
                .length;
            const unreadCount = items.where({
                sourceID: this.model.get('id'),
                unread: true,
                trashed: false
            })
                .length;
            this.model.save({
                'count': unreadCount,
                'countAll': countAll,
                'lastUpdate': Date.now(),
                'hasNew': hasNew || this.model.get('hasNew')
            });
            info.set({
                allCountUnvisited: info.get('allCountUnvisited') + createdNo
            });
            this.improveTitle(this.model);
            // icon is not worth waiting for, feed is already loaded
            Favicon.refresh(this.model);
            return this.onFeedProcessed();
        }

        async improveTitle(source) {
            const title = source.get('title');
            for (const site of sites.all) {
                try {
                    const betterTitle = site.getFeedTitle && await site.getFeedTitle(source.get('url'), title);
                    // might have been renamed or removed in the meantime
                    if (betterTitle && source.get('title') === title && window.sources.get(source.id) === source) {
                        source.save('title', betterTitle);
                        // title of the feed is used for articles without author
                        items.where({sourceID: source.id, author: title}).forEach((item) => item.save('author', betterTitle));
                    }
                } catch (e) {
                    console.log(`Couldn't get title of ${source.get('url')}`, e);
                }
            }
        }

        onTimeout() {
            return this.onFeedProcessed(false, true, 'timeout');
        }

        onError() {
            return this.onFeedProcessed(false, this.request.status > 0);
        }

        getAutoRemoveTime(model) {
            return parseInt(model.get('autoremove')) === -1 ? parseInt(settings.get('autoremove')) : parseInt(model.get('autoremove'));
        }

        getAutoRemoveSetting(model) {
            return model.get('autoremovesetting') === 'USE_GLOBAL' ? settings.get('autoremovesetting') : model.get('autoremovesetting');
        }

        removeOldItems() {
            const autoRemove = this.getAutoRemoveTime(this.model);
            if (!autoRemove) {
                return;
            }
            const itemsFilter = {
                sourceID: this.model.get('id'),
                deleted: false,
                pinned: false
            };

            const autoRemoveSetting = this.getAutoRemoveSetting(this.model);
            if (autoRemoveSetting === 'KEEP_UNVISITED') {
                itemsFilter['visited'] = true;
            }

            if (autoRemoveSetting === 'KEEP_UNREAD') {
                itemsFilter['unread'] = false;
                itemsFilter['visited'] = true;
            }

            const now = Date.now();
            items.where(itemsFilter)
                .forEach((item) => {
                    const date = item.get('dateCreated') || item.get('date');
                    const removalDelayInMs = this.getAutoRemoveTime(this.model) * 24 * 60 * 60 * 1000;
                    if (now - date > removalDelayInMs) {
                        item.markAsDeleted();
                    }
                });
        }

        onFeedProcessed(success = true, isOnline = true, error = '') {
            isOnline = isOnline && (typeof navigator.onLine !== 'undefined' ? navigator.onLine : true);
            if (success && isOnline) {
                this.removeOldItems(this.model);
            }
            const data = {
                isLoading: false,
                lastChecked: Date.now(),
                errorCount: success ? 0 : (isOnline ? this.model.get('errorCount') + 1 : this.model.get('errorCount')),
                folderID: this.model.get('folderID') === '' ? '0' : this.model.get('folderID')
            };
            if (!success && isOnline) {
                data.lastError = error;
                data.lastFailure = data.lastChecked;
            }
            this.model.save(data);
            this.model.trigger('update', {
                ok: success || !isOnline
            });
            this.loader.sourceLoaded(this.model);
            // setTimeout(() => {
            this.downloadNext();
            // }, 100);
        }

        downloadNext() {
            this.model = this.loader.sourcesToLoad.shift();
            if (!this.model) {
                return this.loader.workerFinished(this);
            }
            if (loader.sourcesLoading.includes(this.model)) {
                // may happen if source is still loading after last attempt
                return this.downloadNext();
            }
            this.loader.sourcesLoading.push(this.model);
            if (settings.get('showSpinner')) {
                this.model.set('isLoading', true);
            }
            const proxy = this.model.get('proxyThroughFeedly');
            let url = this.model.get('url');
            if (proxy) {
                const i = items.where({
                    sourceID: sourceID
                });
                let date = 0;
                i.forEach((item) => {
                    if (item.date > date) {
                        date = item.date;
                    }
                });
                url = 'https://cloud.feedly.com/v3/streams/contents?streamId=feed%2F' + encodeURIComponent(url) + '&count=' + (1000) + ('&newerThan=' + (date));
            }
            this.request.open('GET', url);
            this.request.setRequestHeader('Cache-Control', 'no-store, no-cache, must-revalidate, post-check=0, pre-check=0');
            this.request.setRequestHeader('Pragma', 'no-cache');
            this.request.setRequestHeader('X-Time-Stamp', Date.now());
            if (!proxy && (this.model.get('username') || this.model.get('password'))) {
                const username = this.model.get('username') || '';
                const password = this.model.getPass() || '';
                this.request.withCredentials = true;
                this.request.setRequestHeader('Authorization', 'Basic ' + btoa(`${username}:${password}`));
            }
            this.request.send();
        }
    };
});
