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
 *     - content - HTML or text to use instead of the one read by the generic parser
 *     - data - object with values worth keeping, updated together with the feed
 * - getKey(url) - the same identifier made of address, finds articles saved before under a different one, null if there's none
 * - getFeedTitle(url, title) - promise of better title for feed that calls itself title, null to keep it
 * - getIconAddress(url, getDocument) - promise of address of the icon for given feed, null to use icon of the website
 *
 * used when feed is added:
 * - getFeedUrl(url, tools) - (promise of) address of the feed for given address of the website, null if it's not supported,
 *   throws if there should be a feed, but it can't be found; url is an object of URL
 *
 * used by the reader:
 * - matches(url) - recognizes article by its address, not needed if it was recognized by parse
 * - download(url, tools, signal, data) - promise of details that feed doesn't have, saved with the article, null if there are none
 * - hasArticle(url) - true if full article can be extracted from the page, for feeds without contents
 * - isComplete(details) - false if details are going to change and shouldn't be saved
 * - cleanContent(root, {enclosures}) - modifies HTML of the article before it's displayed
 * - render({url, content, data, details, enclosures}, tools) - describes what to display, everything is optional, details are null until downloaded
 *     - media - {url, image, badge}, picture displayed above the content
 *     - stats - list of short texts displayed below the title
 *     - facts - list of [label, value] displayed as a table
 *     - text - plain text, textLinks - {timestamp(seconds), hashtag(name)} addresses for parts of the text
 *     - html - HTML displayed when there's no text
 *     - files - list of {name, url, info} displayed below the content
 *     - links - list of {text, url, showHost} displayed as buttons
 * - getEmbed(url) - {url, image} to display instead of <iframe> embedded in any article
 */
define(['./youtube', './nyaa', './steam', './github', './hackernews'], function (...sites) {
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

        /**
         * @param address {String}
         * @return {Promise} address of the feed, or null if none of the sites recognizes the address
         */
        getFeedUrl: async function (address, tools) {
            const url = new URL(address);
            for (const site of sites) {
                const feedUrl = site.getFeedUrl && await site.getFeedUrl(url, tools);
                if (feedUrl) {
                    return feedUrl;
                }
            }
            return null;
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
