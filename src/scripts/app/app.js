/**
 * @module App
 */
define([
        'controllers/comm',
        'layouts/Layout', 'collections/Actions', 'layouts/FeedsLayout', 'layouts/ArticlesLayout',
        'layouts/ContentLayout', 'staticdb/shortcuts', 'preps/extendNative'
    ],
    function (comm, Layout, Actions, FeedsLayout, ArticlesLayout, ContentLayout, shortcuts) {

        document.documentElement.style.fontSize = bg.settings.get('uiFontSize') + '%';

        document.addEventListener('contextmenu', function (event) {
            if (!event.target.matches('#content header, #content header *, input')) {
                event.preventDefault();
            }
        });

        chrome.runtime.onMessage.addListener(onMessage);

        function getFrameDocuments() {
            return [...document.querySelectorAll('[name="sandbox"]')].map((frame) => frame.contentDocument);
        }

        function changeUserStyle() {
            [document, ...getFrameDocuments()].forEach((targetDocument) => {
                const customStyleTag = targetDocument.querySelector('[data-custom-style]');
                if (customStyleTag) {
                    customStyleTag.textContent = bg.settings.get('userStyle');
                }
            });
        }

        function changeTheme() {
            window.theme.update(bg.settings, getFrameDocuments());
        }

        function onMessage(message) {
            if (message.action === 'changeUserStyle') {
                changeUserStyle();
            }
            if (message.action === 'changeTheme') {
                changeTheme();
            }
        }

        const app = window.app = new (Layout.extend({
            el: 'body',
            fixURL: function (url) {
                return url.search(/[a-z]+:\/\//) === -1 ? 'https://' + url : url;
            },
            events: {
                'mousedown': 'handleMouseDown'
            },
            initialize: function () {
                this.actions = new Actions();

                window.addEventListener('blur', (event) => {
                    this.hideContextMenus();
                    if (event.target instanceof window.Window) {
                        comm.trigger('stop-blur');
                    }
                });

                bg.settings.on('change:layout', this.handleLayoutChange, this);
                bg.settings.on('change:showOnlyUnreadSources', this.handleUnreadFilterChange, this);
                bg.sources.on('clear-events', this.handleClearEvents, this);
            },
            handleClearEvents: function (id) {
                if (window == null || id === tabID) {
                    bg.settings.off('change:layout', this.handleLayoutChange, this);
                    bg.settings.off('change:showOnlyUnreadSources', this.handleUnreadFilterChange, this);
                    bg.sources.off('clear-events', this.handleClearEvents, this);
                }
            },
            handleUnreadFilterChange: function () {
                document.body.classList.toggle('only-unread', bg.settings.get('showOnlyUnreadSources') === 'yes');
            },
            handleLayoutChange: function () {
                if (bg.settings.get('layout') === 'vertical') {
                    this.layoutToVertical();
                    this.articles.enableResizing(bg.settings.get('layout'), bg.settings.get('posC'));
                } else {
                    this.layoutToHorizontal();
                    this.articles.enableResizing(bg.settings.get('layout'), bg.settings.get('posB'));
                }
            },
            layoutToVertical: function () {
                document.querySelector('#second-pane').classList.add('vertical');
            },
            layoutToHorizontal: function () {
                document.querySelector('#second-pane').classList.remove('vertical');
            },

            handleMouseDown: function (event) {
                if (!event.target.matches('.context-menu, .context-menu *')) {
                    this.hideContextMenus();
                }
            },
            hideContextMenus: function () {
                comm.trigger('hide-overlays', {blur: true});
            },
            start: function () {
                const isLoaded = () => {
                    if (bg.loaded) {
                        this.attach('feeds', new FeedsLayout);
                        this.attach('articles', new ArticlesLayout);
                        this.attach('content', new ContentLayout);

                        this.feeds.enableResizing('horizontal', bg.settings.get('posA'));
                        this.articles.enableResizing('horizontal', bg.settings.get('posB'));
                        changeUserStyle();
                        changeTheme();
                        this.handleUnreadFilterChange();
                        this.handleLayoutChange();
                        document.querySelector('body').classList.remove('loading');
                    } else {
                        setTimeout(isLoaded, 150);
                    }
                };
                isLoaded();
            },
            handleKeyDown: (event) => {
                const activeElement = document.activeElement;
                const hotkeys = bg.settings.get('hotkeys');

                if (activeElement && (activeElement.tagName === 'INPUT' || activeElement.tagName === 'TEXTAREA')) {
                    return;
                }

                let shortcut = '';
                if (event.ctrlKey) {
                    shortcut += 'ctrl+';
                }
                if (event.altKey) {
                    shortcut += 'alt+';
                }
                if (event.shiftKey) {
                    shortcut += 'shift+';
                }

                if (event.keyCode > 46 && event.keyCode < 91) {
                    shortcut += String.fromCharCode(event.keyCode).toLowerCase();
                } else if (event.keyCode in shortcuts.keys) {
                    shortcut += shortcuts.keys[event.keyCode];
                } else {
                    return;
                }

                const activeRegion = activeElement.closest('.region');
                const activeRegionName = activeRegion ? activeRegion.id : null;

                if (activeRegionName && activeRegionName in hotkeys) {
                    if (shortcut in hotkeys[activeRegionName]) {
                        app.actions.execute(hotkeys[activeRegionName][shortcut], event);
                        event.preventDefault();
                        return false;
                    }
                }

                if (shortcut in hotkeys.global) {
                    app.actions.execute(hotkeys.global[shortcut], event);
                    event.preventDefault();
                    return false;
                }
            }
        }));
        // Background page outlives this window, so everything it holds for us has to be released.
        // Do not reload the extension here: that closes the tab instead of refreshing it.
        window.addEventListener('pagehide', () => {
            try {
                bg.sources.trigger('clear-events', tabID);
            } catch (e) {
                // background page is already gone, extension is being reloaded or disabled
            }
        });
        window.addEventListener('pageshow', (event) => {
            if (event.persisted) {
                location.reload();
            }
        });

        document.addEventListener('keydown', app.handleKeyDown);

        return app;
    });
