(() => {
  const select = selector => document.querySelector(selector);
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let observer;
  function enhanceCards() {
    observer?.disconnect();
    const cards = [...document.querySelectorAll('.post-card,.category-card,.about-card,.about-intro,.side-panel,.profile-card,.gallery-panel,.journal,.journal-entry,.tag-directory,.tag-archive')];
    if (media.matches || !('IntersectionObserver' in window)) {
      document.querySelectorAll('.reveal-card').forEach(card => card.classList.add('is-visible'));
      return;
    }
    observer = new IntersectionObserver((entries, activeObserver) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          activeObserver.unobserve(entry.target);
        }
      });
    }, {threshold: 0, rootMargin: '0px 0px 40px 0px'});
    cards.forEach((card,index) => {
      card.style.setProperty('--reveal-delay', `${Math.min(index % 3 * 45,90)}ms`);
      card.classList.add('reveal-card');
      observer.observe(card);
    });
  }
  function scrollFeedback() {
    const prose = select('.article-card > .prose');
    let progress = 0;
    if (prose) {
      const top = prose.getBoundingClientRect().top + scrollY;
      const distance = Math.max(1, prose.offsetHeight - innerHeight + 180);
      progress = Math.min(100, Math.max(0, (scrollY - top + 150) / distance * 100));
    }
    select('#reading-progress-bar').style.width = `${progress}%`;
    select('.reading-progress').classList.toggle('active', !!prose);
    select('#back-top').hidden = scrollY < 350;
    select('#reading-percent').textContent = prose ? `${Math.round(progress)}%` : '顶部';
  }
  document.addEventListener('page-rendered', () => { enhanceCards(); scrollFeedback(); });
  media.addEventListener('change', enhanceCards);
  window.addEventListener('scroll', scrollFeedback, {passive:true});
  select('#back-top').addEventListener('click', () => window.scrollTo({top:0,behavior:media.matches?'instant':'smooth'}));
  enhanceCards(); scrollFeedback();

  const tracks = window.MUSIC_CONFIG.tracks;
  if(!tracks.length){select('#music-widget').hidden=true;return;}
  const audio = select('#site-audio');
  const widget = select('#music-widget');
  const panel = select('#music-panel');
  const launcher = select('#music-launcher');
  const playButton = select('#music-play');
  const seek = select('#track-seek');
  const feedback = select('#music-feedback');
  const miniStatus = select('#mini-music-status');
  const queue = select('#music-playlist');
  const modeButton = select('#music-mode');
  const volume = select('#music-volume');
  const modes = ['列表循环','单曲循环','顺序播放'];
  const preferenceKey = 'yanghong.music.preferences';
  const preferences = readPreferences();
  const failed = new Set();
  let index = Math.max(0, Math.min(tracks.length-1, Number(window.MUSIC_CONFIG.startIndex)||0));
  let mode = preferences.mode;
  let generation = 0;
  let loading = false;
  let loadTimer;
  let continuing = false;
  volume.value = String(preferences.volume);
  audio.volume = Number(volume.value);
  updateMode();
  const formatTime = value => Number.isFinite(value) ? `${Math.floor(value/60)}:${String(Math.floor(value%60)).padStart(2,'0')}` : '0:00';
  function readPreferences() {
    const defaults = {volume: 0.5, mode: 0};
    try {
      const saved = JSON.parse(localStorage.getItem(preferenceKey));
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return defaults;
      return {
        volume: typeof saved.volume === 'number' && Number.isFinite(saved.volume) && saved.volume >= 0 && saved.volume <= 1 ? saved.volume : defaults.volume,
        mode: Number.isInteger(saved.mode) && saved.mode >= 0 && saved.mode < modes.length ? saved.mode : defaults.mode
      };
    } catch {
      return defaults;
    }
  }
  function savePreferences() {
    try {
      localStorage.setItem(preferenceKey, JSON.stringify({volume: audio.volume, mode}));
    } catch {
      // The player still works when browser storage is unavailable.
    }
  }
  function updateMode() {
    modeButton.textContent = ['↻ ','↺ ','☷ '][mode] + modes[mode];
    modeButton.setAttribute('aria-label', '播放模式：' + modes[mode]);
  }
  function setExpanded(expanded) {
    panel.hidden=!expanded;
    launcher.setAttribute('aria-expanded',String(expanded));
    launcher.setAttribute('aria-label',expanded?'收起音乐播放器':'展开音乐播放器');
    widget.classList.toggle('expanded',expanded);
  }
  launcher.addEventListener('click',()=>setExpanded(panel.hidden));
  select('#music-collapse').addEventListener('click',()=>{setExpanded(false);launcher.focus();});
  function renderQueue(){
    queue.replaceChildren();
    tracks.forEach((track,i)=>{
      const row=document.createElement('li');
      const button=document.createElement('button');
      button.type='button';button.className='playlist-track'+(i===index?' selected':'');
      button.setAttribute('aria-label',`选择歌曲：${track.title}，${track.artist}`);
      if(i===index)button.setAttribute('aria-current','true');
      const number=document.createElement('span');number.className='playlist-number';number.textContent=String(i+1).padStart(2,'0');
      const title=document.createElement('span');title.className='playlist-name';title.textContent=track.title;
      const artist=document.createElement('span');artist.className='playlist-artist';artist.textContent=track.status==='external'?'网易云打开':track.artist.replace('SoundHelix · ','');
      button.append(number,title,artist);button.addEventListener('click',()=>chooseTrack(i,true));row.append(button);queue.append(row);
    });
  }
  function updatePlayback(){
    const track=tracks[index];
    const playing=track.status==='audio'&&!audio.paused&&!audio.ended;
    widget.classList.toggle('playing',playing);
    playButton.setAttribute('aria-label',track.status==='external'?'此曲请在网易云收听':(playing?'暂停音乐':'播放音乐'));
    playButton.innerHTML=playing?'<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6ZM14 5h4v14h-4Z"/></svg>':'<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M8 5v14l12-7Z"/></svg>';
    miniStatus.textContent=playing?track.title:(track.status==='external'?track.title+' · 网易云':audio.currentTime?'已暂停 · '+track.title:'音乐角');
    playButton.disabled=track.status==='external'||loading;
  }
  function chooseTrack(nextIndex,play=false,automatic=false){
    generation++;clearTimeout(loadTimer);loading=false;continuing=automatic;
    audio.pause();audio.removeAttribute('src');audio.load();
    index=nextIndex;
    const track=tracks[index];
    select('#track-title').textContent=track.title;
    select('#track-artist').textContent=track.artist;
    select('#track-source').textContent=track.sourceLabel || (track.status==='external'?'网易云收听':'歌曲来源');
    select('#track-source').href=track.externalUrl;
    select('#track-current').textContent='0:00';select('#track-duration').textContent='0:00';
    seek.value=0;seek.disabled=true;
    select('#music-volume').disabled=track.status==='external';
    feedback.textContent=track.note||'点击播放，听听音乐。';
    widget.classList.toggle('external-track',track.status==='external');
    renderQueue();updatePlayback();
    if(play&&track.status==='audio')startPlayback();
  }
  async function startPlayback(){
    if(loading||tracks[index].status!=='audio')return;
    const track=tracks[index];
    const token=generation;
    if(!audio.getAttribute('src'))audio.src=track.src;
    loading=true;feedback.textContent='正在加载音乐…';updatePlayback();
    loadTimer=setTimeout(()=>{
      if(token!==generation||!loading)return;
      generation++;audio.pause();audio.removeAttribute('src');audio.load();loading=false;
      feedback.textContent='音源加载超时，可以切换下一首或到歌曲来源收听。';updatePlayback();
    },15000);
    try{
      await audio.play();if(token!==generation)return;
      failed.delete(track.id);feedback.textContent=track.note||'正在播放';
    }catch(error){
      if(token!==generation)return;
      if(error.name==='NotAllowedError')feedback.textContent='点击播放按钮继续收听。';
      else if(error.name!=='AbortError'){failed.add(track.id);feedback.textContent='此音源暂时无法播放，可以切换下一首。';}
    }finally{
      if(token===generation){clearTimeout(loadTimer);loading=false;updatePlayback();}
    }
  }
  function nextAutomatic(){
    const next=PlaylistModel.nextPlayableIndex(tracks,index,{wrap:mode!==2,unavailable:[...failed]});
    if(next<0){feedback.textContent='当前可播放的曲目已播完。';continuing=false;updatePlayback();return;}
    chooseTrack(next,true,true);
  }
  playButton.addEventListener('click',()=>{
    if(!audio.paused){audio.pause();continuing=false;}
    else{continuing=false;failed.delete(tracks[index].id);startPlayback();}
  });
  select('#music-prev').addEventListener('click',()=>chooseTrack((index+tracks.length-1)%tracks.length,true));
  select('#music-next').addEventListener('click',()=>chooseTrack((index+1)%tracks.length,true));
  modeButton.addEventListener('click',()=>{
    mode = (mode + 1) % modes.length;
    updateMode();
    savePreferences();
  });
  select('#playlist-toggle').addEventListener('click',()=>{queue.hidden=!queue.hidden;select('#playlist-toggle').setAttribute('aria-expanded',String(!queue.hidden));});
  select('#playlist-count').textContent=String(tracks.length);
  audio.addEventListener('loadedmetadata',()=>{select('#track-duration').textContent=formatTime(audio.duration);seek.disabled=!Number.isFinite(audio.duration);});
  audio.addEventListener('timeupdate',()=>{select('#track-current').textContent=formatTime(audio.currentTime);if(Number.isFinite(audio.duration)&&audio.duration)seek.value=Math.round(audio.currentTime/audio.duration*1000);});
  ['play','pause'].forEach(type=>audio.addEventListener(type,updatePlayback));
  audio.addEventListener('ended',()=>{
    if(mode===1&&tracks[index].status==='audio'){audio.currentTime=0;startPlayback();}
    else nextAutomatic();
  });
  audio.addEventListener('error',()=>{
    if(!audio.getAttribute('src'))return;
    failed.add(tracks[index].id);clearTimeout(loadTimer);loading=false;
    feedback.textContent='此音源暂时不可用，可以切换下一首或到歌曲来源收听。';updatePlayback();
    if(continuing)nextAutomatic();
  });
  seek.addEventListener('input',()=>{if(Number.isFinite(audio.duration))audio.currentTime=Number(seek.value)/1000*audio.duration;});
  volume.addEventListener('input', event => {
    const value = Number(event.target.value);
    if (!Number.isFinite(value) || value < 0 || value > 1) return;
    audio.volume = value;
    savePreferences();
  });
  chooseTrack(index);
})();
