/**
 * @module App
 * @submodule views/FolderView
 */
define([
        'backbone', 'views/TopView', 'instances/contextMenus', 'helpers/updateInterval', 'modules/Locale'
    ],
    function (BB, TopView, contextMenus, updateInterval, Locale) {

        /**
         * View for Folder in feed list
         * @class FolderView
         * @constructor
         * @extends views/TopView
         */
        var FolderView = TopView.extend({

            /**
             * Set CSS classnames
             * @property className
             * @default 'list-item folder'
             * @type String
             */
            className: 'sources-list-item folder',

            template: `<div class="folder-arrow mask-icon"></div>
            <span class="source-icon mask-icon closed" style="--icon: url(/images/icons/folder.svg)"></span>
            <span class="source-icon mask-icon opened" style="--icon: url(/images/icons/folder-open.svg)"></span>
            <div class="source-title"></div>
            <div class="source-interval"></div>
            <div class="source-counter"></div>`,

            /**
             * Reference to view/feedList instance. It should be replaced with require('views/feedList')
             * @property list
             * @default null
             * @type Backbone.View
             */
            list: null,
            events: {
                'mousedown': 'handleMouseDown',
                'click': 'handleClick',
                'click .folder-arrow': 'handleClickArrow'
            },

            /**
             * Remembers if articles of this folder were displayed before the click, as the list is about to select it
             * @method handleMouseDown
             * @triggered on mouse down on the folder, before the handler of the list
             */
            handleMouseDown: function () {
                this.wasDisplayed = this.list.selectedItems.length === 1 && this.list.selectedItems[0] === this;
            },

            /**
             * Opens closed folder. Closes opened one, but only if its articles are already displayed
             * @method handleClick
             * @triggered on click on the folder
             * @param event {MouseEvent}
             */
            handleClick: function (event) {
                if (event.button !== 0 || event.ctrlKey || event.shiftKey || event.metaKey) {
                    return;
                }
                const isDoubleClick = event.detail > 0 && event.detail % 2 === 0;
                if (isDoubleClick && this.toggledByClick) {
                    // double click changes the state only once
                    this.toggledByClick = false;
                    return;
                }
                this.toggledByClick = !this.model.get('opened') || this.wasDisplayed;
                if (this.toggledByClick) {
                    this.handleClickArrow(event);
                }
            },

            /**
             * Shows context menu for folder
             * @method showContextMenu
             * @triggered on right mouse click
             * @param event {MouseEvent}
             */
            showContextMenu: function (event) {
                if (!this.el.classList.contains('selected')) {
                    this.list.select(this, event);
                }
                contextMenus.get('folder').currentSource = this.model;
                contextMenus.get('folder').show(event.clientX, event.clientY);
            },

            /**
             * Initializations (*constructor*)
             * @method initialize
             * @param opt {Object} I don't use it, but it is automatically passed by Backbone
             * @param list {Backbone.View} Reference to feedList
             */
            initialize: function (opt, list) {
                this.list = list;
                this.el.view = this;

                this.model.on('destroy', this.handleModelDestroy, this);
                this.model.on('change', this.render, this);
                this.model.on('change:title', this.handleChangeTitle, this);
                bg.sources.on('clear-events', this.handleClearEvents, this);

                this.el.dataset.id = this.model.get('id');
            },

            /**
             * Places folder to its right place after renaming
             * @method handleChangeTitle
             * @triggered when title of folder is changed
             */
            handleChangeTitle: function () {
                const folderViews = [...document.querySelectorAll('.folder')];
                this.list.insertBefore(this.render(), folderViews);

                const feedsInFolder = [...document.querySelectorAll('[data-in-folder="' + this.model.get('id') + '"')];


                feedsInFolder.forEach((element) => {
                    element.parentNode.removeChild(element);
                });
                feedsInFolder.forEach((element) => {
                    this.list.placeSource(element.view);
                });
            },

            /**
             * If the tab is closed, it will remove all events bound to bgprocess
             * @method handleClearEvents
             * @triggered when bgprocesses triggers clear-events event
             * @param id {Number} ID of closed tab
             */
            handleClearEvents: function (id) {
                if (window == null || id === tabID) {
                    this.clearEvents();
                }
            },

            /**
             * Removes all events bound to bgprocess
             * @method clearEvents
             */
            clearEvents: function () {
                this.model.off('destroy', this.handleModelDestroy, this);
                this.model.off('change', this.render, this);
                this.model.off('change:title', this.handleChangeTitle, this);
                bg.sources.off('clear-events', this.handleClearEvents, this);
            },

            /**
             * If the folder model is removed from DB/Backbone then remove it from DOM as well
             * @method handleModelDestroy
             * @triggered When model is removed from DB/Backbone
             * @param id {Number} ID of closed tab
             */
            handleModelDestroy: function () {
                this.list.destroySource(this);
            },

            /**
             * If user clicks on folder arrow then show/hide its content
             * @method handleClickArrow
             * @triggered  Left click on folder arrow
             * @param event {MouseEvent}
             */
            handleClickArrow: function (event) {
                let opened = !this.model.get('opened');
                this.model.save('opened', opened);
                const items = document.querySelectorAll('.source[data-in-folder="' + this.model.get('id') + '"]');
                [...items].forEach((item) => {
                    item.hidden = !opened;
                });
                event.stopPropagation();
            },

            /**
             * Reference to requestAnimationFrame frame. It is used to prevent multiple render calls in one frame
             * @property renderInterval
             * @type String|Number
             */
            renderInterval: 'first-time',


            /**
             * Renders folder view
             * @method render
             */
            render: function () {
                if (this.model.get('count') > 0) {
                    this.el.classList.add('has-unread');
                } else {
                    this.el.classList.remove('has-unread');
                }


                const data = Object.create(this.model.attributes);
                if (this.model.get('opened')) {
                    this.el.classList.add('opened');
                } else {
                    this.el.classList.remove('opened');
                }
                // replacing elements during a click would cancel it
                if (!this.el.firstChild) {
                    this.el.appendChild(document.createRange().createContextualFragment(this.template));
                }
                this.el.querySelector('.source-title').textContent = data.title;
                this.el.querySelector('.source-counter').textContent = data.count;
                const interval = updateInterval.ofFolder(this.model.id);
                updateInterval.render(this.el.querySelector('.source-interval'), interval);

                this.setTitle(this.model.get('count'), this.model.get('countAll'));
                if (interval !== null) {
                    this.el.title += `\n${Locale.UPDATE_INTERVAL}: ${updateInterval.format(interval)}`;
                }

                return this;
            },

            /**
             * Data to send to middle column (list of articles) when folder is selected
             * @method render
             * @param event {MouseEvent}
             */
            getSelectData: function (event) {
                return {
                    action: 'new-folder-select',
                    value: this.model.id,
                    unreadOnly: !!event.altKey
                };
            }
        });

        return FolderView;
    });
