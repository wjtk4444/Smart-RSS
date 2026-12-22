/**
 * @module App
 * @submodule views/AddFeed
 */
define([
    'views/Properties', 'modules/Locale', 'helpers/articleDetails', 'sites/index'
], function (Properties, Locale, articleDetails, sites) {
    /**
     * Form for adding new feed, has the same fields as properties of the feed
     * @class AddFeed
     * @constructor
     * @extends views/Properties
     */
    return Properties.extend({
        id: 'add-feed',
        heading: Locale.ADD_RSS_SOURCE,

        show: function () {
            let folderID = '0';
            const selected = require('views/feedList').selectedItems[0];
            // make sure source is not added to folder which is not in db
            if (selected && selected.el.classList.contains('folder') && bg.folders.get(selected.model.get('id'))) {
                folderID = selected.model.get('id');
            }

            this.current = new bg.Source({folderID: folderID});
            this.renderSource();

            // address is the only thing needed, so it goes first
            const address = this.el.querySelector('#prop-url');
            address.required = true;
            address.pattern = '.*\\S.*';
            address.closest('.dialog-fields').prepend(address.closest('label'));
            address.focus();
        },

        /**
         * Replaces address of the website with address of its feed
         * @method prepare
         */
        prepare: async function () {
            const input = this.el.querySelector('#prop-url');
            const url = app.fixURL(input.value.trim());
            try {
                const feedUrl = await sites.getFeedUrl(url, articleDetails.tools);
                if (feedUrl) {
                    input.value = feedUrl;
                }
                return '';
            } catch (e) {
                console.log('Could not find feed of ' + url, e);
                return Locale.FEED_NOT_FOUND;
            }
        },

        /**
         * Adds the feed, or selects it if it was already added
         * @method save
         */
        save: function () {
            const data = this.getSourceData();
            const uid = data.url.replace(/^(.*:)?(\/\/)?(www*?\.)?/, '').replace(/\/$/, '');
            const duplicate = bg.sources.findWhere({uid: uid});
            if (duplicate) {
                app.trigger('focus-feed', duplicate.get('id'));
                return;
            }

            // address gets replaced with title of the feed
            data.title = data.title || data.url;
            const password = this.el.querySelector('#prop-password').value;
            if (password) {
                this.current.setPass(password);
                data.password = this.current.get('password');
            }

            const newFeed = bg.sources.create(data, {wait: true});
            app.trigger('focus-feed', newFeed.get('id'));
        }
    });
});
