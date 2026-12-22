/**
 * @module App
 * @submodule views/AddFeed
 */
define([
    'backbone', 'modules/Locale', 'text!templates/addFeed.html'
], function (BB, Locale, addFeedTemplate) {
    /**
     * Form for adding new feed
     * @class AddFeed
     * @constructor
     * @extends Backbone.View
     */
    return BB.View.extend({
        tagName: 'form',
        id: 'add-feed',
        events: {
            'submit': 'handleSubmit',
            'click [type=button]': 'hide',
            'keydown': 'handleKeyDown'
        },

        initialize: function () {
            this.el.hidden = true;
        },

        show: function () {
            this.el.replaceChildren(document.createRange().createContextualFragment(Locale.translateHTML(addFeedTemplate)));
            this.el.hidden = false;
            this.el.elements.address.focus();
        },

        hide: function () {
            this.el.hidden = true;
        },

        handleKeyDown: function (event) {
            // otherwise app would handle keys as its shortcuts
            event.stopPropagation();
            if (event.key === 'Escape') {
                this.hide();
            }
        },

        handleSubmit: function (event) {
            event.preventDefault();
            const address = this.el.elements.address.value.trim();
            if (!address) {
                return;
            }
            this.addFeed(app.fixURL(address), this.el.elements.title.value.trim());
            this.hide();
        },

        /**
         * Adds feed to the selected folder, or selects the feed if it was already added
         * @method addFeed
         * @param url {String}
         * @param title {String} title of the feed is used when empty
         */
        addFeed: function (url, title) {
            const uid = url.replace(/^(.*:)?(\/\/)?(www*?\.)?/, '').replace(/\/$/, '');
            const duplicate = bg.sources.findWhere({uid: uid});
            if (duplicate) {
                app.trigger('focus-feed', duplicate.get('id'));
                return;
            }

            let folderID = '0';
            const selected = require('views/feedList').selectedItems[0];
            // make sure source is not added to folder which is not in db
            if (selected && selected.el.classList.contains('folder') && bg.folders.get(selected.model.get('id'))) {
                folderID = selected.model.get('id');
            }

            const newFeed = bg.sources.create({
                title: title || url,
                url: url,
                updateEvery: -1,
                folderID: folderID
            }, {wait: true});
            app.trigger('focus-feed', newFeed.get('id'));
        }
    });
});
