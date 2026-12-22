/**
 * @module App
 * @submodule views/contentView
 */
define([
        'backbone',
        'helpers/formatDate',
        'helpers/stripTags',
        'helpers/articleContent',
        'helpers/articleDetails',
        'sites/index',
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
              articleContent,
              articleDetails,
              sites,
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

        /**
         * Available for all websites with dedicated support, see scripts/sites
         */
        const siteTools = {
            Locale: Locale,
            formatNumber: (number) => new Intl.NumberFormat(bg.settings.get('lang')).format(number),
            formatCount: (count) => new Intl.NumberFormat(bg.settings.get('lang'), {notation: 'compact', maximumFractionDigits: 1}).format(count),
            formatSize: (size) => {
                const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
                const index = size ? Math.min(Math.floor(Math.log2(size) / 10), units.length - 1) : 0;
                return new Intl.NumberFormat(bg.settings.get('lang'), {maximumFractionDigits: 1}).format(size / 1024 ** index) + ' ' + units[index];
            }
        };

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

                    const site = sites.find(model);
                    const savedDetails = articleDetails.getSaved(model);
                    const isParsed = this.view !== 'feed' && (!site || !!(site.hasArticle && site.hasArticle(model.get('url'))));
                    const content = isParsed ? await this.getParsedContent(model, controller.signal) : model.get('content');
                    // the same content is returned when website is not available
                    const article = isParsed && content !== model.get('content') ? content : '';
                    const page = site && this.getPage(site, model, savedDetails, article);

                    await app.content.sandbox.ready;
                    if (controller.signal.aborted) {
                        return;
                    }

                    this.show();
                    this.renderHeader(model, source, page);
                    this.renderContent(model, content, page);
                    document.querySelector('#content').scrollTo(0, 0);

                    if (savedDetails) {
                        if (!site) {
                            this.renderDetails(savedDetails);
                        }
                    } else if (bg.settings.get('fetchDetails') === 'yes') {
                        // skip articles that are only passed by when moving through the list
                        await new Promise((resolve) => setTimeout(resolve, 250));
                        if (controller.signal.aborted) {
                            return;
                        }
                        const details = await articleDetails.download(model, site, controller.signal);
                        if (!details || controller.signal.aborted) {
                            return;
                        }
                        if (site) {
                            this.updatePage(page, this.getPage(site, model, details, article));
                        } else {
                            this.renderDetails(details);
                        }
                    }
                }, 50);

                return this;
            },

            /**
             * Gets description of what to display for website with dedicated support
             * @method getPage
             * @param site {Object}
             * @param model {Item}
             * @param details {Object|null}
             * @param article {String} HTML extracted from the website, if requested
             * @return {Object}
             */
            getPage: function (site, model, details, article) {
                const content = model.get('content');
                const enclosures = [].concat(model.get('enclosure') || []).filter((enclosure) => enclosure.url);
                const page = Object.assign({stats: [], facts: [], text: '', html: '', files: [], links: []}, site.render({
                    url: model.get('url'),
                    content: content === '&nbsp;' ? '' : content,
                    data: JSON.parse(model.get('siteData') || '{}'),
                    details: details,
                    enclosures: enclosures
                }, siteTools));
                page.base = model.get('url');
                if (article) {
                    page.text = '';
                    page.html = article;
                } else if (site.cleanContent) {
                    page.clean = (root) => site.cleanContent(root, {enclosures: enclosures});
                }
                return page;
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
            renderHeader: function (model, source, page) {
                const fragment = toFragment(contentViewTemplate);
                const title = stripTags(model.get('title')).trim() || '<no title>';

                fragment.querySelector('h1').textContent = title;

                fragment.querySelector('.author').textContent = model.get('author');
                fragment.querySelector('.date').textContent = this.getFormattedDate(model.get('date'));
                const pinButton = fragment.querySelector('.pin-button');
                pinButton.title = Locale.PIN;
                pinButton.classList.toggle('pinned', model.get('pinned'));

                const container = fragment.querySelector('#enclosures');
                if (page) {
                    fragment.querySelector('.stats').textContent = page.stats.filter(Boolean).join(' · ');
                    if (page.media) {
                        container.appendChild(this.createMedia(page.media, title));
                    }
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
             * Creates picture that opens the website
             * @method createMedia
             */
            createMedia: function (media, title) {
                const cover = document.createElement('a');
                cover.className = 'video';
                cover.target = '_blank';
                cover.rel = 'noopener';
                cover.href = media.url;
                cover.title = media.url;
                cover.setAttribute('aria-label', title);
                cover.style.backgroundImage = `url("${media.image}")`;

                const badge = document.createElement('span');
                badge.className = 'video-duration';
                badge.textContent = media.badge || '';
                cover.appendChild(badge);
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
            renderContent: function (model, content, page) {
                const frameDocument = app.content.sandbox.el.contentDocument;
                const url = model.get('url');
                frameDocument.documentElement.style.fontSize = bg.settings.get('articleFontSize') + '%';

                frameDocument.querySelector('#smart-rss-content').replaceChildren(page ? this.createPageContent(page) : articleContent.fromHTML(content, url));

                this.renderLinks(page ? page.links : [{text: Locale.FULL_ARTICLE, url: url, showHost: true}]);
            },

            /**
             * Displays buttons below the content
             * @method renderLinks
             * @param links {Array} list of {text, url, showHost}
             */
            renderLinks: function (links) {
                const footer = app.content.sandbox.el.contentDocument.querySelector('#smart-rss-content-footer');
                footer.replaceChildren(...links.filter((link) => link.url).map((data) => {
                    const link = document.createElement('a');
                    link.className = 'smart-rss-link';
                    link.rel = 'noopener';
                    link.href = data.url;
                    link.title = data.url;
                    link.textContent = data.text;
                    if (data.showHost) {
                        const address = document.createElement('span');
                        address.textContent = articleContent.shortenUrl(data.url).split('/')[0];
                        link.appendChild(address);
                    }
                    return link;
                }));
            },

            /**
             * Creates content for website with dedicated support
             * @method createPageContent
             * @param page {Object} result of getPage
             * @return {DocumentFragment}
             */
            createPageContent: function (page) {
                const fragment = document.createDocumentFragment();
                const facts = page.facts.filter(([, value]) => value);
                if (facts.length) {
                    fragment.append(articleContent.fromFacts(facts));
                }
                if (page.text) {
                    fragment.append(articleContent.fromText(page.text, page.textLinks));
                } else if (page.html) {
                    fragment.append(articleContent.fromHTML(page.html, page.base, page.clean));
                }
                if (page.files.length) {
                    fragment.append(articleContent.fromFiles(page.files));
                }
                return fragment;
            },

            /**
             * Updates already displayed article after its details get downloaded
             * @method updatePage
             * @param previous {Object} displayed result of getPage
             * @param page {Object} the new one
             */
            updatePage: function (previous, page) {
                this.el.querySelector('.stats').textContent = page.stats.filter(Boolean).join(' · ');
                const differs = (...names) => names.some((name) => JSON.stringify(page[name]) !== JSON.stringify(previous[name]));

                const badge = this.el.querySelector('.video-duration');
                if (badge && page.media && page.media.image === previous.media.image) {
                    // don't load the picture again
                    badge.textContent = page.media.badge || '';
                } else if (differs('media')) {
                    const title = this.el.querySelector('h1').textContent;
                    this.el.querySelector('#enclosures').replaceChildren(...(page.media ? [this.createMedia(page.media, title)] : []));
                }
                if (differs('facts', 'text', 'html', 'files')) {
                    app.content.sandbox.el.contentDocument.querySelector('#smart-rss-content').replaceChildren(this.createPageContent(page));
                }
                if (differs('links')) {
                    this.renderLinks(page.links);
                }
            },

            /**
             * Adds data downloaded from the website to already displayed article
             * @method renderDetails
             * @param details {Object} data from helpers/articleDetails
             */
            renderDetails: function (details) {
                const container = app.content.sandbox.el.contentDocument.querySelector('#smart-rss-content');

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
