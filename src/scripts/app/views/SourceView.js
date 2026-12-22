define([
        'backbone', 'views/TopView', 'instances/contextMenus', 'helpers/setFavicon', 'helpers/formatDateTime', 'helpers/updateInterval', 'modules/Locale'
    ],
    function (BB, TopView, contextMenus, setFavicon, formatDateTime, updateInterval, Locale) {
        return TopView.extend({
            className: 'sources-list-item source',
            list: null,
            initialize: function (opt, list) {
                this.list = list;
                this.model.on('change', this.render, this);
                this.model.on('destroy', this.handleModelDestroy, this);
                this.model.on('change:title', this.handleChangeTitle, this);
                bg.sources.on('clear-events', this.handleClearEvents, this);
                this.el.dataset.id = this.model.get('id');
                this.el.view = this;
            },
            handleClearEvents: function (id) {
                if (window == null || id === tabID) {
                    this.clearEvents();
                }
            },
            clearEvents: function () {
                this.model.off('change', this.render, this);
                this.model.off('destroy', this.handleModelDestroy, this);
                this.model.off('change:title', this.handleChangeTitle, this);
                bg.sources.off('clear-events', this.handleClearEvents, this);
            },
            showContextMenu: function (e) {
                if (!this.el.classList.contains('selected')) {
                    app.feeds.feedList.select(this, e);
                }
                contextMenus.get('source').currentSource = this.model;
                contextMenus.get('source').show(e.clientX, e.clientY);
            },
            handleChangeTitle: function () {
                this.list.placeSource(this);
            },
            handleModelDestroy: function () {
                this.list.destroySource(this);
            },
            render: function () {
                this.el.classList.remove('has-unread');
                this.el.classList.remove('loading');
                this.el.classList.remove('broken');

                if (this.model.get('count') > 0) {
                    this.el.classList.add('has-unread');
                }

                if (this.model.isBroken()) {
                    this.el.classList.add('broken');
                }

                if (this.model.get('isLoading')) {
                    this.el.classList.add('loading');
                }


                if (this.model.get('folderID') !== '0') {
                    this.el.dataset.inFolder = this.model.get('folderID');
                } else {
                    this.el.hidden = false;
                    delete this.el.dataset.inFolder;
                }

                this.setTitle(this.model.get('count'), this.model.get('countAll'));
                const interval = this.model.getUpdateInterval();
                this.el.title += `\n${Locale.UPDATE_INTERVAL}: ${updateInterval.format(interval)}`;
                const lastUpdate = this.model.get('lastUpdate');
                this.el.title += `\n${Locale.LAST_UPDATE}: ${lastUpdate ? formatDateTime(lastUpdate) : Locale.NEVER}`;
                const lastFailure = this.model.get('lastFailure');
                if (lastFailure) {
                    this.el.title += `\n${Locale.LAST_FAILURE}: ${formatDateTime(lastFailure)} (${this.model.get('lastError') || '?'})`;
                }

                while (this.el.firstChild) {
                    this.el.removeChild(this.el.firstChild);
                }
                const data = this.model.toJSON();
                const fragment = document.createRange().createContextualFragment(this.template);
                setFavicon(fragment.querySelector('.source-icon.icon'), data.favicon);
                fragment.querySelector('.source-title').textContent = data.title;
                fragment.querySelector('.source-counter').textContent = data.count;
                updateInterval.render(fragment.querySelector('.source-interval'), updateInterval.isDifferentThanParent(this.model) ? interval : null);
                this.el.appendChild(fragment);

                if (bg.sourceToFocus === this.model.get('id')) {
                    setTimeout(function () {
                        app.trigger('focus-feed', bg.sourceToFocus);
                        bg.sourceToFocus = null;
                    }, 0);
                }

                return this;
            }
        });
    });
