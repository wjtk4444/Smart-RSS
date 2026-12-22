/**
 * News of games, https://store.steampowered.com/feeds/news/app/ID
 * @module Sites
 * @submodule sites/steam
 */
define(function () {
    const STORE = 'https://store.steampowered.com';
    const NEWS = /^https:\/\/(?:store\.steampowered|steamcommunity)\.com\/(?:ogg|games|news\/app|app|feeds\/news\/app)\/(\d+)(?:\/|$|\?)/;

    // address of the embedded player is malformed, there's an additional quote before the identifier
    const VIDEO = /<div[^>]*\sdata-youtube="(?:&quot;)?([\w-]+)[^>]*>.*?<\/iframe>\s*<\/div>/gs;

    const HEADINGS = {bb_h1: 'h2', bb_h2: 'h3', bb_h3: 'h4'};

    function getAppId(url) {
        const match = NEWS.exec(url || '');
        return match ? match[1] : null;
    }

    return {
        name: 'steam',
        title: 'Steam',

        parse: function (node) {
            const link = node.querySelector('link');
            const description = node.querySelector('description');
            if (!link || !description || !this.matches(link.textContent.trim())) {
                return null;
            }
            return {
                content: description.textContent.replace(VIDEO, '<iframe src="https://www.youtube.com/embed/$1"></iframe>')
            };
        },

        getFeedUrl: function (url) {
            const id = getAppId(url.toString());
            return id && !url.pathname.startsWith('/feeds/') ? `${STORE}/feeds/news/app/${id}/` : null;
        },

        /**
         * Feed is called "570 RSS Feed"
         */
        getFeedTitle: async function (url, title) {
            const id = getAppId(url);
            if (!id || !new RegExp(`^${id}\\b.*RSS`, 'i').test(title)) {
                return null;
            }
            const response = await fetch(`${STORE}/api/appdetails?appids=${id}&filters=basic`, {credentials: 'omit'});
            const app = (await response.json())[id];
            return app && app.success ? app.data.name : null;
        },

        matches: (url) => !!getAppId(url) && !/\/feeds\//.test(url),

        render: function ({url, content, enclosures}, {Locale}) {
            const image = enclosures.find((enclosure) => enclosure.medium === 'image');
            return {
                media: image && {url: url, image: image.url},
                html: content,
                links: [
                    {text: `${Locale.OPEN_ON} Steam`, url: url},
                    {text: Locale.GAME_PAGE, url: `${STORE}/app/${getAppId(url)}`}
                ]
            };
        },

        cleanContent: function (root, {enclosures}) {
            const displayed = enclosures.map((enclosure) => enclosure.url);
            [...root.querySelectorAll('img[src]')].forEach((image) => {
                // translated version doesn't have to exist, website replaces it with this one using a script
                const address = image.dataset.fallbackSrc || image.getAttribute('src');
                image.src = address;
                if (displayed.includes(address)) {
                    const link = image.closest('a');
                    (link && !link.textContent.trim() && link.querySelectorAll('img').length === 1 ? link : image).remove();
                }
            });
            [...root.querySelectorAll('ul > br, ol > br')].forEach((element) => element.remove());
            Object.entries(HEADINGS).forEach(([className, name]) => {
                [...root.querySelectorAll('.' + className)].forEach((element) => {
                    const heading = document.createElement(name);
                    heading.append(...element.childNodes);
                    element.replaceWith(heading);
                });
            });
            // empty lines left after the removed image
            const isEmpty = (node) => !node.textContent.trim() && !(node.querySelector && node.querySelector('img, iframe, video')) && !/^(IMG|IFRAME|VIDEO|HR)$/.test(node.nodeName);
            while (root.firstChild && isEmpty(root.firstChild)) {
                root.firstChild.remove();
            }
            [...root.querySelectorAll('a[href*="/linkfilter/"]')].forEach((link) => {
                const parameters = new URL(link.href, STORE).searchParams;
                const address = parameters.get('u') || parameters.get('url') || '';
                if (/^https?:\/\//.test(address)) {
                    link.href = address;
                }
            });
        }
    };
});
