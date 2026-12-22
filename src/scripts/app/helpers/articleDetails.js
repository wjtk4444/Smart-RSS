/**
 * Downloads data missing in the feed from the website of the article
 * @module App
 * @submodule helpers/articleDetails
 */
define(['helpers/youtube'], function (youtube) {
    const failed = new Set();

    async function getPage(url, signal) {
        const response = await fetch(url, {signal: signal, credentials: 'include', referrerPolicy: 'no-referrer'});
        const type = response.headers.get('content-type') || '';
        if (!response.ok || !type.includes('html')) {
            throw new Error(`${response.status} ${type} on ${url}`);
        }
        return {text: await response.text(), url: response.url || url};
    }

    /**
     * Reads object assigned to the variable in the script of the page
     */
    function readObject(text, variable) {
        const match = new RegExp(variable + '\\s*=\\s*\\{').exec(text);
        if (!match) {
            return null;
        }
        const start = match.index + match[0].length - 1;
        let depth = 0;
        let inString = false;
        for (let i = start; i < text.length; i++) {
            const character = text[i];
            if (inString) {
                if (character === '\\') {
                    i++;
                } else if (character === '"') {
                    inString = false;
                }
            } else if (character === '"') {
                inString = true;
            } else if (character === '{') {
                depth++;
            } else if (character === '}' && --depth === 0) {
                return JSON.parse(text.substring(start, i + 1));
            }
        }
        return null;
    }

    async function getVideoDetails(videoId, signal) {
        const page = await getPage(youtube.getWatchUrl(videoId), signal);
        const data = readObject(page.text, 'ytInitialPlayerResponse');
        if (!data || !data.videoDetails || data.videoDetails.videoId !== videoId) {
            throw new Error('No details of video ' + videoId);
        }
        const video = data.videoDetails;
        const microformat = data.microformat && data.microformat.playerMicroformatRenderer || {};
        return {
            description: video.shortDescription || '',
            duration: parseInt(video.lengthSeconds, 10) || 0,
            views: parseInt(video.viewCount, 10) || 0,
            likes: parseInt(microformat.likeCount, 10) || 0
        };
    }

    async function getArticleDetails(url, signal) {
        const page = await getPage(url, signal);
        const pageDocument = new DOMParser().parseFromString(page.text, 'text/html');
        const read = (...names) => {
            for (const name of names) {
                const element = pageDocument.querySelector(`meta[property="${name}"], meta[name="${name}"]`);
                if (element && element.content.trim()) {
                    return element.content.trim();
                }
            }
            return '';
        };
        let image = read('og:image', 'twitter:image');
        try {
            image = image && new URL(image, page.url).toString();
        } catch (e) {
            image = '';
        }
        return {
            description: read('og:description', 'twitter:description', 'description'),
            image: /^https?:/.test(image) ? image : ''
        };
    }

    return {
        /**
         * @param model {Item}
         * @return {Object|null} details downloaded before
         */
        getSaved: function (model) {
            try {
                return JSON.parse(model.get('details') || 'null');
            } catch (e) {
                return null;
            }
        },

        /**
         * @param model {Item}
         * @param videoId {String|null}
         * @param signal {AbortSignal}
         * @return {Promise} details or null if website doesn't provide them
         */
        download: async function (model, videoId, signal) {
            const url = model.get('url');
            if (failed.has(model.id) || !/^https?:/.test(url)) {
                return null;
            }
            try {
                const details = await (videoId ? getVideoDetails(videoId, signal) : getArticleDetails(url, signal));
                // duration of the live stream is not known until it ends
                if (!model.get('deleted') && (!videoId || details.duration)) {
                    // string, because objects created here disappear with this window
                    model.save('details', JSON.stringify(details));
                }
                return details;
            } catch (e) {
                if (e.name !== 'AbortError') {
                    failed.add(model.id);
                    console.log('Could not get details', e);
                }
                return null;
            }
        }
    };
});
