/**
 * @module App
 * @submodule helpers/youtube
 */
define(function () {
    const ID = /^[\w-]{6,20}$/;

    return {
        /**
         * @param address {String} any address of video
         * @return {String|null}
         */
        getVideoId: function (address) {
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
        },
        getWatchUrl: (id) => `https://www.youtube.com/watch?v=${id}`,
        getEmbedUrl: (id) => `https://www.youtube-nocookie.com/embed/${id}`,
        getPosterUrl: (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
    };
});
