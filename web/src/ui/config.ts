// Where static files (sample photos, audio) are served from. The standalone build serves them next
// to index.html, the hosted site from the site root.
let assetBase = '/';
export const setAssetBase = (b: string) => { assetBase = b.endsWith('/') ? b : b + '/'; };
export const assetUrl = (path: string) => assetBase + path.replace(/^\//, '');
export const fixtureUrl = (name: string) => assetUrl('fixtures/' + name);
