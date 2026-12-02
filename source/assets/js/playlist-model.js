(function(root){
  function nextPlayableIndex(tracks,index,{direction=1,wrap=true,unavailable=[]}={}){
    const blocked=new Set(unavailable);
    for(let offset=1;offset<=tracks.length;offset++){
      const raw=index+offset*direction;
      if(!wrap&&(raw<0||raw>=tracks.length))return -1;
      const candidate=(raw%tracks.length+tracks.length)%tracks.length;
      const track=tracks[candidate];
      if(track.status==='audio'&&track.src&&!blocked.has(track.id))return candidate;
    }
    return -1;
  }
  const api={nextPlayableIndex};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.PlaylistModel=api;
})(typeof window!=='undefined'?window:globalThis);
