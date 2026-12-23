/**
 * @module Sites
 * @submodule sites/youtube
 */
define(function () {
    const ID = /^[\w-]{6,20}$/;
    const NAMESPACE = 'http://www.youtube.com/xml/schemas/2015';

    const getWatchUrl = (id) => `https://www.youtube.com/watch?v=${id}`;
    const getPosterUrl = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

    /**
     * @param address {String} any address of video
     * @return {String|null}
     */
    function getVideoId(address) {
        let url;
        try {
            url = new URL(address);
        } catch (e) {
            return null;
        }
        const host = url.hostname.replace(/^(www|m|music)\./, '');
        let id = null;
        if (host === 'youtu.be') {
            id = url.pathname.split('/')[1];
        } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
            const match = /^\/(?:shorts|live|embed|v)\/([^/]+)/.exec(url.pathname);
            id = match ? match[1] : url.pathname === '/watch' ? url.searchParams.get('v') : null;
        }
        return id && ID.test(id) ? id : null;
    }

    function formatDuration(duration) {
        const parts = [Math.floor(duration / 3600), Math.floor(duration / 60) % 60, duration % 60];
        if (!parts[0]) {
            parts.shift();
        }
        return parts.map((part, index) => index ? String(part).padStart(2, '0') : part).join(':');
    }

    return {
        name: 'youtube',
        title: 'YouTube',

        // the same video may have different addresses: shorts, additional parameters
        getKey: function (url) {
            const id = getVideoId(url);
            return id && getWatchUrl(id);
        },

        parse: function (node) {
            const element = node.getElementsByTagNameNS(NAMESPACE, 'videoId')[0];
            const id = element && element.textContent.trim();
            if (!id) {
                return null;
            }
            return {
                // address may change for the same video, older versions used it for shorts
                key: getWatchUrl(id),
                oldKeys: [`https://www.youtube.com/shorts/${id}`]
            };
        },

        /**
         * Accepts addresses of channels, playlists and videos (channel of the video is used)
         */
        getFeedUrl: async function (url, tools) {
            const isShort = url.hostname === 'youtu.be';
            if ((!isShort && !/^(www\.|m\.)?youtube\.com$/.test(url.hostname)) || url.pathname.startsWith('/feeds/')) {
                return null;
            }
            const getChannelFeed = (id) => `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`;

            const channel = /^\/channel\/(UC[\w-]{22})/.exec(url.pathname);
            if (channel) {
                return getChannelFeed(channel[1]);
            }
            if (url.pathname === '/playlist' && url.searchParams.get('list')) {
                return `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(url.searchParams.get('list'))}`;
            }

            const videoId = getVideoId(url.toString());
            if (videoId) {
                const page = await tools.getPage(getWatchUrl(videoId));
                return getChannelFeed(tools.readObject(page.text, 'ytInitialPlayerResponse').videoDetails.channelId);
            }
            if (!/^\/(@|c\/|user\/)[^/]/.test(url.pathname)) {
                return null;
            }
            const page = await tools.getPage(`https://www.youtube.com${url.pathname}`);
            const id = /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"|"externalId":"(UC[\w-]{22})"/.exec(page.text);
            if (!id) {
                throw new Error('No identifier of the channel');
            }
            return getChannelFeed(id[1] || id[2]);
        },

        /**
         * Avatar of the channel
         */
        getIconAddress: async function (url, getDocument) {
            if (!/(^|\.)youtube\.com$/.test(url.hostname) || url.pathname === '/' || settings.get('youtubeAvatars') !== 'yes') {
                return null;
            }
            const page = await getDocument(url.toString());
            const image = page.document.querySelector('meta[property="og:image"]');
            if (!image || !/^https:\/\/[\w.-]+\.(googleusercontent|ggpht)\.com\//.test(image.content)) {
                return null;
            }
            return image.content.replace(/=s\d+/, '=s128');
        },

        matches: (url) => !!getVideoId(url),

        download: async function (url, tools, signal) {
            const id = getVideoId(url);
            const page = await tools.getPage(getWatchUrl(id), signal);
            const data = tools.readObject(page.text, 'ytInitialPlayerResponse');
            if (!data || !data.videoDetails || data.videoDetails.videoId !== id) {
                throw new Error('No details of video ' + id);
            }
            const video = data.videoDetails;
            const microformat = data.microformat && data.microformat.playerMicroformatRenderer || {};
            return {
                description: video.shortDescription || '',
                duration: parseInt(video.lengthSeconds, 10) || 0,
                views: parseInt(video.viewCount, 10) || 0,
                likes: parseInt(microformat.likeCount, 10) || 0
            };
        },

        // duration of the live stream is not known until it ends
        isComplete: (details) => details.duration > 0,

        render: function ({url, content, details}, {Locale, formatCount}) {
            const id = getVideoId(url);
            const {description = '', duration, views, likes} = details || {};
            return {
                media: {
                    url: getWatchUrl(id),
                    image: getPosterUrl(id),
                    badge: duration ? formatDuration(duration) : ''
                },
                stats: [
                    views && `${formatCount(views)} ${Locale.VIEWS}`,
                    likes && `${formatCount(likes)} ${Locale.LIKES}`
                ],
                text: description.length > content.length ? description : content,
                textLinks: {
                    timestamp: (seconds) => `${getWatchUrl(id)}&t=${seconds}s`,
                    hashtag: (name) => `https://www.youtube.com/hashtag/${encodeURIComponent(name.toLowerCase())}`
                },
                links: [{text: `${Locale.OPEN_ON} YouTube`, url: url}]
            };
        },

        getEmbed: function (url) {
            const id = getVideoId(url);
            return id && {url: getWatchUrl(id), image: getPosterUrl(id)};
        }
    };
});
