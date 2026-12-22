/**
 * Websites with dedicated support, used by both background page and reader.
 * To support another one create a file next to this one and add it to the list below.
 *
 * Only name, title and one of parse/matches are required:
 *
 * - name, title - identifier and displayed name
 *
 * used when feed gets updated:
 * - parse(node) - reads <item>/<entry> of the feed, returns null if it's from other website, otherwise object with optional
 *     - key, oldKeys - identifier of the article, if the one provided by the feed is not reliable, and the ones used before
 *     - data - object with values worth keeping, updated together with the feed and never makes article unread
 * - keepsRead - true if article shouldn't become unread after its title changes
 * - getIconAddress(url, getDocument) - promise of address of the icon for given feed, null to use icon of the website
 *
 * used by the reader:
 * - matches(url) - recognizes article by its address, not needed if it was recognized by parse
 * - download(url, tools, signal) - promise of details that feed doesn't have, saved with the article
 * - isComplete(details) - false if details are going to change and shouldn't be saved
 * - render({url, content, data, details}, tools) - describes what to display, everything is optional, details are null until downloaded
 *     - media - {url, image, badge}, picture displayed above the content
 *     - stats - list of short texts displayed below the title
 *     - facts - list of [label, value] displayed as a table
 *     - text - plain text, textLinks - {timestamp(seconds), hashtag(name)} addresses for parts of the text
 *     - links - list of {text, url} displayed as buttons
 * - getEmbed(url) - {url, image} to display instead of <iframe> embedded in any article
 */
define(['./youtube', './nyaa'], function (...sites) {
    return {
        all: sites,

        get: (name) => sites.find((site) => site.name === name) || null,

        /**
         * @param node {Element} article in the feed
         * @return {Object|null} result of parse extended with the site
         */
        parse: function (node) {
            for (const site of sites) {
                const result = site.parse && site.parse(node);
                if (result) {
                    return Object.assign({site: site}, result);
                }
            }
            return null;
        },

        /**
         * @param model {Item}
         * @return {Object|null}
         */
        find: function (model) {
            return this.get(model.get('site')) || sites.find((site) => site.matches && site.matches(model.get('url'))) || null;
        },

        getEmbed: function (url) {
            for (const site of sites) {
                const embed = site.getEmbed && site.getEmbed(url);
                if (embed) {
                    return embed;
                }
            }
            return null;
        }
    };
});
