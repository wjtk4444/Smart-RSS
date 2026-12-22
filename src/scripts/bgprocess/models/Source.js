/**
 * @module BgProcess
 * @submodule models/Source
 */
define(['backbone'], function (BB) {
    const TOLERATED_ERRORS = 3;
    const TOLERATED_TIME = 24 * 60 * 60 * 1000;

    /**
     * Feed module
     * @class Source
     * @constructor
     * @extends Backbone.Model
     */
    let Source = BB.Model.extend({
        defaults: {
            title: '',
            url: '',
            base: '',
            updateEvery: -1, // in minutes, -1 to use global default
            lastChecked: 0,
            lastUpdate: 0,
            count: 0, // unread
            countAll: 0,
            username: '',
            password: '',
            hasNew: false,
            isLoading: false,
            autoremove: -1, // in days
            autoremovesetting: 'USE_GLOBAL',
            proxyThroughFeedly: false,
            favicon: '/images/feed.png',
            faviconExpires: 0,
            errorCount: 0,
            lastError: '',
            lastFailure: 0,
            lastArticle: 0,
            uid: '',
            openEnclosure: 'global',
            folderID: '0',
            defaultView: 'global'
        },

        initialize: function () {
            this.set('isLoading', false);
        },

        /**
         * Single failures are common (e.g. YouTube is often temporarily unavailable) and there's nothing to do about them.
         * Feed is broken when it never worked, or when it has not been working for a while
         * @method isBroken
         * @return Boolean
         */
        isBroken: function () {
            const lastUpdate = this.get('lastUpdate');
            if (!this.get('errorCount')) {
                return false;
            }
            return !lastUpdate || (this.get('errorCount') >= TOLERATED_ERRORS && Date.now() - lastUpdate > TOLERATED_TIME);
        },

        /**
         * How many times longer than usual to wait before the next update
         * @method getDelayMultiplier
         * @return Number
         */
        getDelayMultiplier: function () {
            return Math.max(1, 1 + this.get('errorCount') - TOLERATED_ERRORS);
        },

        /**
         * @method getUpdateInterval
         * @return Number how often feed is updated in minutes, 0 if it's updated only manually
         */
        getUpdateInterval: function () {
            const updateEvery = parseInt(this.get('updateEvery'));
            if (updateEvery === 0 || settings.get('disableAutoUpdate')) {
                return 0;
            }
            return updateEvery > 0 ? updateEvery : Source.getDefaultUpdateInterval();
        },

        getPass: function () {
            const str = this.get('password');
            if (str.indexOf('enc:') !== 0) {
                return str;
            }

            let dec = '';
            for (let i = 4; i < str.length; i++) {
                dec += String.fromCharCode(str.charCodeAt(i) - 13);
            }
            return dec;
        },
        setPass: function (str) {
            if (!str) {
                this.save('password', '');
                return;
            }

            let enc = 'enc:';
            for (let i = 0; i < str.length; i++) {
                enc += String.fromCharCode(str.charCodeAt(i) + 13);
            }
            this.set('password', enc);
        }

    }, {
        /**
         * @method getDefaultUpdateInterval
         * @static
         * @return Number interval of feeds without their own setting
         */
        getDefaultUpdateInterval: function () {
            return settings.get('disableAutoUpdate') ? 0 : parseInt(settings.get('updateFrequency')) || 0;
        }
    });

    return Source;
});
