/**
 * Prepares contents of the article to be displayed
 * @module App
 * @submodule helpers/articleContent
 */
define(['helpers/youtube'], function (youtube) {
    const FORBIDDEN = 'script, style, link, meta, base, title, object, embed, applet, frame, frameset, noscript';
    const LINK_MAX_LENGTH = 55;
    const TOKENS = /(https?:\/\/[^\s<>"]+)|(?<![\w:])((?:\d{1,2}:)?\d{1,2}:\d{2})(?![\w:])|(?<![\w&/#])#([\p{L}\p{N}_]{2,})/gu;

    /**
     * https://www.example.com/some/long/path?with=params -> example.com/some/long/pa…
     */
    function shortenUrl(address) {
        let url;
        try {
            url = new URL(address);
        } catch (e) {
            return address;
        }
        let path = url.pathname + url.search + url.hash;
        try {
            path = decodeURI(path);
        } catch (e) {
            // display it as it is
        }
        const text = url.host.replace(/^www\./, '') + (path === '/' ? '' : path);
        return text.length > LINK_MAX_LENGTH ? text.substring(0, LINK_MAX_LENGTH - 1) + '…' : text;
    }

    /**
     * Punctuation after address most likely belongs to the sentence
     */
    function splitUrl(text) {
        let end = text.length;
        while (end > 0) {
            const last = text[end - 1];
            const isUnbalanced = last === ')' && text.substring(0, end).split(')').length > text.substring(0, end).split('(').length;
            if (!isUnbalanced && !/[.,;:!?'\]*]/.test(last)) {
                break;
            }
            end--;
        }
        return [text.substring(0, end), text.substring(end)];
    }

    function createLink(href, text, className) {
        const link = document.createElement('a');
        link.href = href;
        link.textContent = text;
        link.title = href;
        if (className) {
            link.className = className;
        }
        return link;
    }

    function toSeconds(timestamp) {
        return timestamp.split(':').reduce((total, part) => total * 60 + parseInt(part, 10), 0);
    }

    /**
     * Replaces addresses with links, additionally timestamps and hashtags in descriptions of videos
     */
    function linkifyText(text, videoId) {
        const result = document.createDocumentFragment();
        let position = 0;
        for (const match of text.matchAll(TOKENS)) {
            const [token, address, timestamp, hashtag] = match;
            let link;
            let rest = '';
            if (address) {
                const [href, punctuation] = splitUrl(address);
                link = createLink(href, shortenUrl(href));
                rest = punctuation;
            } else if (!videoId) {
                continue;
            } else if (timestamp) {
                link = createLink(`${youtube.getWatchUrl(videoId)}&t=${toSeconds(timestamp)}s`, timestamp, 'timestamp');
            } else {
                link = createLink(`https://www.youtube.com/hashtag/${encodeURIComponent(hashtag.toLowerCase())}`, token);
            }
            result.append(text.substring(position, match.index), link, rest);
            position = match.index + token.length;
        }
        result.append(text.substring(position));
        return result;
    }

    function linkify(root) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const nodes = [];
        while (walker.nextNode()) {
            const node = walker.currentNode;
            if (/https?:\/\//.test(node.data) && !node.parentElement.closest('a, pre, code, textarea, svg')) {
                nodes.push(node);
            }
        }
        nodes.forEach((node) => node.replaceWith(linkifyText(node.data)));
    }

    function resolveUrls(root, base) {
        [['href', 'a[href]'], ['src', '[src]'], ['poster', '[poster]']].forEach(([attribute, selector]) => {
            [...root.querySelectorAll(selector)].forEach((element) => {
                const value = element.getAttribute(attribute).trim();
                if (value.startsWith('#')) {
                    return;
                }
                try {
                    const url = new URL(value, base);
                    if (!/^(https?|mailto|magnet|data|tel):$/.test(url.protocol) || (attribute === 'href' && url.protocol === 'data:')) {
                        element.removeAttribute(attribute);
                        return;
                    }
                    element.setAttribute(attribute, url.toString());
                } catch (e) {
                    element.removeAttribute(attribute);
                }
            });
        });
    }

    return {
        shortenUrl: shortenUrl,

        /**
         * @param html {String} content of the article
         * @param base {String} address of the article
         * @return {DocumentFragment}
         */
        fromHTML: function (html, base) {
            // nothing gets loaded nor executed in this document
            const root = new DOMParser().parseFromString(html, 'text/html').body;
            [...root.querySelectorAll(FORBIDDEN)].forEach((element) => element.remove());
            resolveUrls(root, base);
            [...root.querySelectorAll('img')].forEach((image) => {
                // tracking pixels
                if (image.getAttribute('width') === '1' || image.getAttribute('height') === '1') {
                    image.remove();
                    return;
                }
                image.setAttribute('loading', 'lazy');
            });
            [...root.querySelectorAll('iframe')].forEach((frame) => {
                const videoId = youtube.getVideoId(frame.src);
                if (videoId) {
                    const link = createLink(youtube.getWatchUrl(videoId), '', 'video-link');
                    const image = document.createElement('img');
                    image.src = youtube.getPosterUrl(videoId);
                    image.alt = 'YouTube';
                    link.append(image);
                    frame.replaceWith(link);
                }
            });
            linkify(root);

            const fragment = document.createDocumentFragment();
            fragment.append(...root.childNodes);
            return fragment;
        },

        /**
         * @param text {String} description of the video
         * @param videoId {String}
         * @return {DocumentFragment}
         */
        fromVideoDescription: function (text, videoId) {
            const fragment = document.createDocumentFragment();
            const element = document.createElement('div');
            element.className = 'plain-text';
            element.append(linkifyText(text.replace(/\r\n?/g, '\n').trim(), videoId));
            fragment.append(element);
            return fragment;
        }
    };
});
