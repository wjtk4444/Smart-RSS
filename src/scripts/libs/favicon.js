/**
 * Downloads icons of feeds
 * @module BgProcess
 * @submodule libs/favicon
 */
define(function () {
    const DEFAULT_ICON = '/images/feed.png';
    const ICON_SIZE = 64;
    const MAX_CANDIDATES = 6;
    const HOUR = 60 * 60;
    const DAY = 24 * HOUR;

    /**
     * Feeds from the same website (e.g. YouTube) are usually updated together, don't download the same icon many times
     */
    const pending = new Map();

    function now() {
        return Math.round(Date.now() / 1000);
    }

    async function request(url, read) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        try {
            const response = await fetch(url, {signal: controller.signal, credentials: 'include'});
            if (!response.ok) {
                throw new Error(`${response.status} on ${url}`);
            }
            return await read(response);
        } finally {
            clearTimeout(timeout);
        }
    }

    function getWebsite(source) {
        for (const address of [source.get('base'), source.get('url')]) {
            try {
                const url = new URL(address);
                if (/^https?:$/.test(url.protocol)) {
                    return url;
                }
            } catch (e) {
                // try next one
            }
        }
        return null;
    }

    function isYouTube(url) {
        return /(^|\.)youtube\.com$/.test(url.hostname);
    }

    function getDocument(url) {
        return request(url, async (response) => {
            return {
                document: new DOMParser().parseFromString(await response.text(), 'text/html'),
                url: response.url || url
            };
        });
    }

    function resolveUrl(address, base) {
        try {
            return new URL(address, base).toString();
        } catch (e) {
            return null;
        }
    }

    /**
     * The smaller the number, the better the icon
     */
    function rateIcon(link) {
        const rel = link.getAttribute('rel').toLowerCase();
        if (rel.includes('apple-touch')) {
            return 1000;
        }
        const size = parseInt(link.getAttribute('sizes'), 10);
        if (!size) {
            return 100;
        }
        return size >= 32 ? size - 32 : 200 - size;
    }

    async function getCandidates(website) {
        if (settings.get('faviconSource') === 'duckduckgo') {
            return ['https://icons.duckduckgo.com/ip3/' + website.host + '.ico'];
        }
        if (settings.get('faviconSource') === 'google') {
            return ['https://www.google.com/s2/favicons?sz=64&domain=' + website.host];
        }

        const candidates = [];
        try {
            const page = await getDocument(website.origin + '/');
            [...page.document.querySelectorAll('link[rel~="icon" i][href], link[rel~="apple-touch-icon" i][href]')]
                .sort((a, b) => rateIcon(a) - rateIcon(b))
                .forEach((link) => candidates.push(resolveUrl(link.getAttribute('href'), page.url)));
        } catch (e) {
            // website itself may be unavailable, the icon still may be there
        }
        return [...new Set(candidates.filter(Boolean).slice(0, MAX_CANDIDATES - 1).concat(website.origin + '/favicon.ico'))];
    }

    async function getAvatar(website) {
        const page = await getDocument(website.toString());
        const image = page.document.querySelector('meta[property="og:image"]');
        if (!image || !/^https:\/\/[\w.-]+\.(googleusercontent|ggpht)\.com\//.test(image.content)) {
            throw new Error('No avatar on ' + website);
        }
        return image.content.replace(/=s\d+/, '=s' + ICON_SIZE * 2);
    }

    function readAsDataURL(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
        });
    }

    /**
     * Servers happen to respond with error pages or broken files, make sure that image can be displayed
     */
    async function toIcon(dataURI, isVector) {
        const image = new Image();
        image.src = dataURI;
        await image.decode();
        if (isVector) {
            return dataURI;
        }
        const {naturalWidth: width, naturalHeight: height} = image;
        if (width < 2 || height < 2) {
            throw new Error('Icon is empty');
        }
        if (Math.max(width, height) <= ICON_SIZE) {
            return dataURI;
        }
        const scale = ICON_SIZE / Math.max(width, height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/png');
    }

    function getExpirationDate(headers) {
        const maxAge = /max-age=(\d+)/i.exec(headers.get('cache-control') || '');
        const expires = Date.parse(headers.get('expires') || '');
        let duration = 7 * DAY;
        if (maxAge) {
            duration = parseInt(maxAge[1], 10);
        } else if (expires) {
            duration = Math.round(expires / 1000) - now();
        }
        return now() + Math.min(Math.max(duration, DAY), 30 * DAY);
    }

    function downloadIcon(url) {
        return request(url, async (response) => {
            const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
            if (type.startsWith('text/')) {
                throw new Error('Not an image on: ' + url);
            }
            const isVector = type === 'image/svg+xml';
            const blob = new Blob([await response.arrayBuffer()], {type: type.startsWith('image/') ? type : 'image/x-icon'});
            return {
                favicon: await toIcon(await readAsDataURL(blob), isVector),
                faviconExpires: getExpirationDate(response.headers)
            };
        });
    }

    async function downloadFirst(urls) {
        for (const url of urls) {
            try {
                return await downloadIcon(url);
            } catch (e) {
                // try next one
            }
        }
        throw new Error('No usable icon');
    }

    function getWebsiteIcon(website) {
        const key = website.origin;
        if (!pending.has(key)) {
            const promise = getCandidates(website).then(downloadFirst);
            const forget = () => setTimeout(() => pending.delete(key), 60 * 1000);
            promise.then(forget, forget);
            pending.set(key, promise);
        }
        return pending.get(key);
    }

    /**
     * Finds icon for given source
     * @return {Promise} attributes to save in the source
     */
    async function checkFavicon(source) {
        const website = getWebsite(source);
        if (!website) {
            throw new Error('Unknown website of ' + source.get('url'));
        }
        if (isYouTube(website) && website.pathname !== '/' && settings.get('youtubeAvatars') === 'yes') {
            try {
                return await downloadIcon(await getAvatar(website));
            } catch (e) {
                // use icon of the website
            }
        }
        return getWebsiteIcon(website);
    }

    /**
     * Updates icon if the current one is expired. The current one is kept if anything goes wrong.
     * @return {Promise}
     */
    async function refresh(source) {
        if (source.get('faviconExpires') >= now()) {
            return;
        }
        let changes;
        try {
            changes = await checkFavicon(source);
        } catch (e) {
            console.log(`Couldn't load icon of ${source.get('url')}`, e);
            changes = {faviconExpires: now() + (source.get('favicon') === DEFAULT_ICON ? 6 * HOUR : DAY)};
        }
        // might have been removed in the meantime
        if (sources.get(source.id) === source) {
            source.save(changes);
        }
    }

    return {checkFavicon, refresh};
});
