/**
 * @module App
 * @submodule views/contentView
 */
define([
        'backbone',
        'helpers/formatDate',
        'helpers/stripTags',
        'helpers/youtube',
        'helpers/articleContent',
        'helpers/articleDetails',
        'modules/Locale',
        'text!templates/contentView.html',
        'text!templates/enclosureGeneral.html',
        'text!templates/enclosureAudio.html',
        'text!templates/enclosureImage.html',
        'text!templates/enclosureVideo.html',
        '../../libs/readability'

    ],
    function (BB,
              formatDate,
              stripTags,
              youtube,
              articleContent,
              articleDetails,
              Locale,
              contentViewTemplate,
              enclosureGeneral,
              enclosureAudio,
              enclosureImage,
              enclosureVideo,
              Readability
    ) {
        /**
         * Feed contents shorter than this are only a teaser, description from the website may tell more
         */
        const SHORT_CONTENT_LENGTH = 200;

        function toFragment(template) {
            return document.createRange().createContextualFragment(template);
        }

        function formatDuration(duration) {
            const parts = [Math.floor(duration / 3600), Math.floor(duration / 60) % 60, duration % 60];
            if (!parts[0]) {
                parts.shift();
            }
            return parts.map((part, index) => index ? String(part).padStart(2, '0') : part).join(':');
        }

        function formatCount(count) {
            return new Intl.NumberFormat(bg.settings.get('lang'), {notation: 'compact', maximumFractionDigits: 1}).format(count);
        }

        /**
         * Full view of one article (right column)
         * @class ContentView
         * @constructor
         * @extends Backbone.View
         */
        let ContentView = BB.View.extend({

            /**
             * Tag name of content view element
             * @property tagName
             * @default 'header'
             * @type String
             */
            tagName: 'header',
            events: {
                'mousedown': 'handleMouseDown',
                'click .pin-button': 'handlePinClick',
                'keydown': 'handleKeyDown'
            },

            view: '',

            /**
             * Changes pin state
             * @method handlePinClick
             * @triggered on click on pin button
             * @param event {MouseEvent}
             */
            handlePinClick: function (event) {
                const target = event.target;
                if (target.classList.contains('pinned')) {
                    target.classList.remove('pinned');
                } else {
                    target.classList.add('pinned');
                }
                this.model.save({
                    pinned: target.classList.contains('pinned')
                });
            },


            /**
             * Called when new instance is created
             * @method initialize
             */
            initialize: function () {

                this.on('attach', this.handleAttached);

                bg.items.on('change:pinned', this.handleItemsPin, this);
                bg.sources.on('clear-events', this.handleClearEvents, this);
            },

            /**
             * Sets comm event listeners
             * @method handleAttached
             * @triggered when content view is attached to DOM
             */
            handleAttached: function () {
                app.on('select:article-list', function (data) {
                    this.handleNewSelected(bg.items.findWhere({id: data.value}));
                }, this);

                app.on('space-pressed', function () {
                    this.handleSpace();
                }, this);

                app.on('no-items:article-list', function () {
                    clearTimeout(this.renderTimeout);
                    if (this.abortController) {
                        this.abortController.abort();
                    }
                    this.model = null;
                    this.hide();
                }, this);

            },

            /**
             * Next page in article or next unread article
             * @method handleSpace
             * @triggered when space is pressed in middle column
             */
            handleSpace: function () {
                const content = document.querySelector('#content');
                if (content.scrollTop + content.clientHeight >= content.scrollHeight - 1) {
                    app.trigger('give-me-next');
                } else {
                    content.scrollBy({top: content.clientHeight * 0.85, behavior: 'smooth'});
                }
            },

            /**
             * Unbinds all listeners to bg process
             * @method handleClearEvents
             * @triggered when tab is closed/refreshed
             * @param id {Number} id of the closed tab
             */
            handleClearEvents: function (id) {
                if (window == null || id === tabID) {
                    bg.items.off('change:pinned', this.handleItemsPin, this);
                    bg.sources.off('clear-events', this.handleClearEvents, this);
                }
            },

            /**
             * Sets the pin button state
             * @method handleItemsPin
             * @triggered when the pin state of the article is changed
             * @param model {Item} article that had its pin state changed
             */
            handleItemsPin: function (model) {
                if (model === this.model) {
                    const pinButton = this.el.querySelector('.pin-button');
                    if (this.model.get('pinned')) {
                        pinButton.classList.add('pinned');
                    } else {
                        pinButton.classList.remove('pinned');
                    }
                }
            },

            /**
             * Gets formatted date (according to settings) from given unix time
             * @method getFormattedDate
             * @param unixtime {Number}
             */
            getFormattedDate: function (unixtime) {
                const dateFormats = {normal: 'DD.MM.YYYY', iso: 'YYYY-MM-DD', us: 'MM/DD/YYYY'};
                const pickedFormat = dateFormats[bg.settings.get('dateType') || 'normal'] || dateFormats['normal'];

                const timeFormat = bg.settings.get('hoursFormat') === '12h' ? 'H:mm a' : 'hh:mm:ss';

                return formatDate(new Date(unixtime), pickedFormat + ' ' + timeFormat);
            },

            /**
             * Rendering of article is delayed with timeout for 50ms to speed up quick select changes in article list.
             * This property contains descriptor for that timeout.
             * @property renderTimeout
             * @default null
             * @type Number
             */
            renderTimeout: null,

            /**
             * Aborts download of data for previously displayed article
             * @property abortController
             * @default null
             * @type AbortController
             */
            abortController: null,

            /**
             * Renders articles content asynchronously
             * @method render
             * @chainable
             */
            render: function (overrideView = '') {
                clearTimeout(this.renderTimeout);
                if (this.abortController) {
                    this.abortController.abort();
                }
                const controller = this.abortController = new AbortController();

                this.renderTimeout = setTimeout(async () => {
                    const model = this.model;
                    if (!model) {
                        return;
                    }
                    const source = model.getSource();
                    const sourceDefaultView = source.get('defaultView');
                    this.view = overrideView || (sourceDefaultView === 'global' ? bg.settings.get('defaultView') : sourceDefaultView);

                    const videoId = youtube.getVideoId(model.get('url'));
                    const content = videoId || this.view === 'feed' ? model.get('content') : await this.getParsedContent(model, controller.signal);

                    await app.content.sandbox.ready;
                    if (controller.signal.aborted) {
                        return;
                    }

                    this.show();
                    this.renderHeader(model, source, videoId);
                    this.renderContent(model, content, videoId);
                    document.querySelector('#content').scrollTo(0, 0);

                    const savedDetails = articleDetails.getSaved(model);
                    if (savedDetails) {
                        this.renderDetails(savedDetails, videoId);
                    } else if (bg.settings.get('fetchDetails') === 'yes') {
                        // skip articles that are only passed by when moving through the list
                        await new Promise((resolve) => setTimeout(resolve, 250));
                        if (controller.signal.aborted) {
                            return;
                        }
                        const details = await articleDetails.download(model, videoId, controller.signal);
                        if (details && !controller.signal.aborted) {
                            this.renderDetails(details, videoId);
                        }
                    }
                }, 50);

                return this;
            },

            /**
             * Gets content of the article from its website
             * @method getParsedContent
             * @param model {Item}
             * @param signal {AbortSignal}
             * @return {Promise}
             */
            getParsedContent: async function (model, signal) {
                const parsedContent = model.get('parsedContent') || {};
                if (this.view in parsedContent) {
                    return parsedContent[this.view];
                }
                try {
                    const response = await fetch(model.get('url'), {
                        method: 'GET',
                        redirect: 'follow', // manual, *follow, error
                        referrerPolicy: 'no-referrer',
                        signal: signal
                    });
                    const websiteDocument = new DOMParser().parseFromString(await response.text(), 'text/html');
                    const content = new Readability(websiteDocument).parse().content;
                    if (bg.settings.get('cacheParsedArticles') === 'true') {
                        // object has to be created by the background page to outlive this window
                        model.save('parsedContent', bg.JSON.parse(JSON.stringify(Object.assign({}, parsedContent, {[this.view]: content}))));
                    }
                    return content;
                } catch (e) {
                    // website is not available or there's no article to be found
                    return model.get('content');
                }
            },

            /**
             * Displays title, information about the article and attached media
             * @method renderHeader
             */
            renderHeader: function (model, source, videoId) {
                const fragment = toFragment(contentViewTemplate);
                const title = stripTags(model.get('title')).trim() || '<no title>';

                const h1 = fragment.querySelector('h1');
                if (bg.settings.get('titleIsLink') && model.get('url')) {
                    const link = document.createElement('a');
                    link.target = '_blank';
                    link.rel = 'noopener';
                    link.tabIndex = -1;
                    link.href = model.get('url');
                    link.textContent = title;
                    h1.appendChild(link);
                } else {
                    h1.textContent = title;
                }

                fragment.querySelector('.author').textContent = model.get('author');
                fragment.querySelector('.date').textContent = this.getFormattedDate(model.get('date'));
                const pinButton = fragment.querySelector('.pin-button');
                pinButton.title = Locale.PIN;
                pinButton.classList.toggle('pinned', model.get('pinned'));

                const container = fragment.querySelector('#enclosures');
                if (videoId) {
                    container.appendChild(this.createVideo(videoId, title));
                } else {
                    const enclosures = [].concat(model.get('enclosure') || []).filter((enclosure) => enclosure.url);
                    enclosures.forEach((enclosure) => container.appendChild(this.createEnclosure(enclosure)));

                    const openEnclosure = source.get('openEnclosure') === 'global' ? bg.settings.get('openEnclosure') : source.get('openEnclosure');
                    const details = container.querySelector('details');
                    if (details && enclosures.length === 1) {
                        details.open = openEnclosure === 'yes';
                    }
                }

                this.el.replaceChildren(fragment);
            },

            /**
             * Creates cover that gets replaced with the player when clicked
             * @method createVideo
             */
            createVideo: function (videoId, title) {
                const cover = document.createElement('button');
                cover.type = 'button';
                cover.className = 'video';
                cover.title = Locale.PLAY;
                cover.setAttribute('aria-label', Locale.PLAY + ': ' + title);
                cover.style.backgroundImage = `url("${youtube.getPosterUrl(videoId)}")`;

                const duration = document.createElement('span');
                duration.className = 'video-duration';
                cover.appendChild(duration);

                cover.addEventListener('click', () => {
                    const player = document.createElement('iframe');
                    player.className = 'video';
                    player.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
                    player.allowFullscreen = true;
                    player.src = youtube.getEmbedUrl(videoId) + '?autoplay=1';
                    cover.replaceWith(player);
                    player.focus();
                });
                return cover;
            },

            /**
             * Creates preview of the attached file
             * @method createEnclosure
             */
            createEnclosure: function (data) {
                const templates = {image: enclosureImage, video: enclosureVideo, audio: enclosureAudio};
                const fragment = toFragment(templates[data.medium] || enclosureGeneral);

                const image = fragment.querySelector('img');
                if (image) {
                    image.loading = 'lazy';
                    image.src = data.url;
                    image.alt = data.name;
                }
                const mediaSource = fragment.querySelector('source');
                if (mediaSource) {
                    mediaSource.parentElement.preload = 'none';
                    mediaSource.src = data.url;
                    if (data.type) {
                        mediaSource.type = data.type;
                    }
                }

                const link = fragment.querySelector('a');
                link.href = data.url;
                link.title = data.url;
                link.textContent = data.name || articleContent.shortenUrl(data.url);
                return fragment;
            },

            /**
             * Displays content of the article inside of the iframe
             * @method renderContent
             */
            renderContent: function (model, content, videoId) {
                const frameDocument = app.content.sandbox.el.contentDocument;
                const url = model.get('url');
                frameDocument.documentElement.style.fontSize = bg.settings.get('articleFontSize') + '%';

                frameDocument.querySelector('#smart-rss-content').replaceChildren(videoId
                    ? articleContent.fromVideoDescription(content === '&nbsp;' ? '' : content, videoId)
                    : articleContent.fromHTML(content, url));

                const link = frameDocument.querySelector('#smart-rss-url');
                link.setAttribute('href', url || '');
                link.title = url;
                const address = document.createElement('span');
                address.textContent = videoId ? '' : articleContent.shortenUrl(url).split('/')[0];
                link.replaceChildren(videoId ? Locale.OPEN_ON_YOUTUBE : Locale.FULL_ARTICLE, address);
                address.hidden = !!videoId;
            },

            /**
             * Adds data downloaded from the website to already displayed article
             * @method renderDetails
             * @param details {Object} data from helpers/articleDetails
             */
            renderDetails: function (details, videoId) {
                const container = app.content.sandbox.el.contentDocument.querySelector('#smart-rss-content');

                if (videoId) {
                    const duration = this.el.querySelector('.video-duration');
                    if (duration && details.duration) {
                        duration.textContent = formatDuration(details.duration);
                    }
                    this.el.querySelector('.stats').textContent = [
                        details.views && `${formatCount(details.views)} ${Locale.VIEWS}`,
                        details.likes && `${formatCount(details.likes)} ${Locale.LIKES}`
                    ].filter(Boolean).join(' · ');
                    if (details.description.length > container.textContent.length) {
                        container.replaceChildren(articleContent.fromVideoDescription(details.description, videoId));
                    }
                    return;
                }

                const text = container.textContent.trim();
                if (details.description && text.length < SHORT_CONTENT_LENGTH && !details.description.startsWith(text.substring(0, 40))) {
                    const summary = document.createElement('p');
                    summary.className = 'article-summary';
                    summary.textContent = details.description;
                    container.appendChild(summary);
                }

                const hasMedia = container.querySelector('img, video, iframe, picture') || this.el.querySelector('#enclosures').childElementCount;
                if (details.image && !hasMedia) {
                    const image = document.createElement('img');
                    image.className = 'article-image';
                    image.alt = '';
                    image.addEventListener('error', () => image.remove());
                    image.src = details.image;
                    container.prepend(image);
                }
            },

            /**
             * Scrolls to the element of the article when link to it is clicked
             * @method handleContentClick
             * @param event {MouseEvent}
             */
            handleContentClick: function (event) {
                const link = event.target.closest('a');
                const href = link && link.getAttribute('href');
                if (!href || href[0] !== '#') {
                    return;
                }
                event.preventDefault();
                const name = decodeURIComponent(href.substring(1));
                const frameDocument = event.currentTarget;
                const target = frameDocument.getElementById(name) || frameDocument.getElementsByName(name)[0];
                if (target) {
                    const frame = app.content.sandbox.el;
                    document.querySelector('#content').scrollTo(0, frame.offsetTop + target.getBoundingClientRect().top - 60);
                }
            },

            /**
             * Replaces old article model with newly selected one
             * @method handleNewSelected
             * @param model {Item} The new article model
             */
            handleNewSelected: function (model) {
                if (model === this.model) {
                    return;
                }
                this.model = model;
                if (!this.model) {
                    // should not happen but happens
                    this.hide();
                } else {
                    this.render();
                }
            },

            /**
             * Hides contents (header, iframe)
             * @method hide
             */
            hide: function () {
                this.toggle(false);
            },

            /**
             * Show contents (header, iframe)
             * @method show
             */
            show: function () {
                this.toggle(true);
            },

            toggle: function (visible) {
                this.el.hidden = !visible;
                app.content.sandbox.el.hidden = !visible;
            }
        });

        return new ContentView();
    });
