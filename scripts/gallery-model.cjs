function normalizeGallery(input={}) {
 const photos=Array.isArray(input.photos)?input.photos:[];
 const albums=Array.isArray(input.albums)?input.albums.map(a=>({...a})): [{id:'default',title:input.title||'我的相册',notice:input.notice||''}];
 if(!albums.length&&photos.length)albums.push({id:'default',title:input.title||'我的相册',notice:input.notice||''});
 const fallback=albums[0]?.id||'default';
 return {...input,albums,photos:photos.map(photo=>({...photo,album:photo.album||fallback}))};
}
module.exports={normalizeGallery};
