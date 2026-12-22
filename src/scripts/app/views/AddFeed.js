/**
 * @module App
 * @submodule views/AddFeed
 */
define([
    'views/Dialog', 'modules/Locale', 'text!templates/addFeed.html'
], function (Dialog, Locale, addFeedTemplate) {
    /**
     * Form for adding new feed
     * @class AddFeed
     * @constructor
     * @extends views/Dialog
     */
    return Dialog.extend({
        id: 'add-feed',

        show: function () {
            this.open(Locale.ADD_RSS_SOURCE, document.createRange().createContextualFragment(Locale.translateHTML(addFeedTemplate)));
        },

        save: function () {
            const address = this.el.querySelector('[name=address]').value.trim();
            const title = this.el.querySelector('[name=title]').value.trim();
            this.addFeed(app.fixURL(address), title);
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
