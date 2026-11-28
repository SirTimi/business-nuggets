import * as SecureStore from 'expo-secure-store';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { request } from './api';
import { useSession } from './session';
import { imageUri, loadFeed, newest, type Nugget } from './archive';
import { audioSource, isCurrentAccess } from './teaching';

type Track = { item: Nugget; uri: string; owner?: string; kind: 'commentary'|'musical' };
export const playbackRates = [0.75, 1, 1.25, 1.5, 2] as const;
const RATE_KEY = 'business-nuggets.playback-speed';
type Playback = { seriesIds: string[]; queueActive: boolean; addToQueue: (item: Nugget) => Promise<void>; removeFromQueue: (id: string) => void; moveInQueue: (id: string, direction: number) => void; clearQueue: () => void; seriesError: string; playSeries: (items: Nugget[]) => Promise<void>; repeating: boolean; setRepeat: (value: boolean) => void; seek: (seconds: number) => Promise<void>; speed: number; setSpeed: (speed: number) => Promise<void>; track: Track | null; playing: boolean; currentTime: number; duration: number; play: (item: Nugget, kind: Track['kind'], progress?: number, preserveSeries?: boolean) => Promise<void>; toggle: () => void; close: () => void };
const Context = createContext<Playback | null>(null);
function valid(track: Track) { return !track.item.accessExpiresAt || Date.parse(track.item.accessExpiresAt) > Date.now(); }

export function PlaybackProvider({ children }: { children: ReactNode }) {
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const { session } = useSession();
  const owner = session?.token;
  const [speed, setRate] = useState(1);
  const [repeating, setRepeating] = useState(false);
  function setRepeat(value: boolean) { player.loop = value; setRepeating(value); }
  async function seek(seconds: number) { if (!currentTrack || !valid(currentTrack) || !status.isLoaded || status.duration <= 0) return; pending.current = null; generation.current++; await player.seekTo(Math.max(0, Math.min(status.duration, seconds))); }
  useEffect(() => {
    let active = true;
    if (Platform.OS !== 'web') void SecureStore.getItemAsync(RATE_KEY).then(value => {
      const rate = Number(value);
      if (active && playbackRates.some(option => option === rate)) setRate(rate);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => { if (status.isLoaded) player.setPlaybackRate(speed); }, [player, speed, status.isLoaded]);
  async function setSpeed(rate: number) {
    if (!playbackRates.some(option => option === rate)) throw new Error('Invalid playback speed.');
    if (Platform.OS !== 'web') await SecureStore.setItemAsync(RATE_KEY, String(rate));
    setRate(rate);
  }
  const [series, setSeries] = useState<{owner?:string; ids:string[]}|null>(null);
  const [seriesError,setSeriesError]=useState('');
  const queueActive=!!series && series.owner===owner;
  const seriesIds=queueActive && series ? series.ids : [];
  const [track,setTrack] = useState<Track | null>(null);
  const pending = useRef<number | null>(null);
  const generation = useRef(0);
  const lastSaved = useRef(-1);
  const currentTrack = track?.owner === owner ? track : null;
  function close() {
    generation.current++;
    setSeries(null); setSeriesError('');
    pending.current = null;
    player.pause();
    player.replace(null);
    setTrack(null);
  }
  useEffect(() => {
    if (track && track.owner !== owner) { generation.current++; player.pause(); player.replace(null); pending.current=null; setTrack(null); setSeries(null); setSeriesError(''); }
  }, [track,owner,player]);
  useEffect(() => {
    if (!currentTrack || !currentTrack.item.accessExpiresAt) return;
    const delay = Date.parse(currentTrack.item.accessExpiresAt) - Date.now();
    if (delay <= 0) { generation.current++; pending.current = null; player.pause(); player.replace(null); setTrack(null); return; }
    if (delay > 2147483647) return;
    const timer = setTimeout(() => { generation.current++; pending.current = null; player.pause(); player.replace(null); setTrack(null); }, delay);
    return () => clearTimeout(timer);
  }, [currentTrack,player]);
  useEffect(() => {
    if (!currentTrack || !status.isLoaded || pending.current === null || !(status.duration > 0)) return;
    const percentage = pending.current;
    const attempt = generation.current;
    pending.current = null;
    void player.seekTo(status.duration * percentage / 100).then(() => { if (attempt === generation.current && valid(currentTrack)) player.play(); }).catch(() => {});
  }, [currentTrack,status.isLoaded,status.duration,player]);
  useEffect(() => {
    if (!currentTrack || !owner || !status.isLoaded || !(status.duration > 0) || !(status.currentTime > 0) || pending.current !== null) return;
    const percent = Math.min(100,Math.max(0,Math.floor(status.currentTime/status.duration*100)));
    if (percent === lastSaved.current || (percent !== 100 && percent % 5 !== 0)) return;
    lastSaved.current = percent;
    void request('/history',{token:owner,method:'POST',body:{nuggetId:currentTrack.item.id,progress:percent}}).catch(()=>{});
  }, [currentTrack,owner,status.isLoaded,status.currentTime,status.duration]);
  async function play(item: Nugget, kind: Track['kind'], progress = 0, preserveSeries = false) {
    if (!preserveSeries) { setSeries(null); setSeriesError(''); }
    const uri = audioSource(item, kind);
    if (!uri || !/^https?:\/\//i.test(uri)) throw new Error('Audio is unavailable for this teaching.');
    const next = {item,kind,uri,owner};
    if (!valid(next)) throw new Error('This teaching’s access period has expired.');
    if (currentTrack?.item.id===item.id && currentTrack.kind===kind) { generation.current++; pending.current=null; if (status.duration > 0 && status.currentTime >= status.duration - 0.1) await player.seekTo(0); player.play(); return; }
    player.pause();
    generation.current++;
    lastSaved.current = -1;
    pending.current = progress > 0 && progress < 100 ? progress : null;
    player.replace(uri);
    setTrack(next);
    if (pending.current === null) player.play();
  }
  function eligibleSeries(items: Nugget[], feed: Awaited<ReturnType<typeof loadFeed>>, kind: Track['kind'] = 'commentary') {
    const previews=new Set(newest(feed.nuggets).slice(0,3).map(n=>n.id));
    const byId=new Map(feed.nuggets.map(n=>[n.id,n]));
    return items.map(item=>byId.get(item.id)).filter((item): item is Nugget => !!item && (feed.premium||(!item.isGold&&previews.has(item.id))) && !item.locked && !item.accessLocked && item.accessAvailable!==false && isCurrentAccess(item) && /^https?:\/\//i.test(audioSource(item,kind)||''));
  }
  const ownerRef=useRef(owner);
  ownerRef.current=owner;
  async function playSeries(items:Nugget[]) {
    const attempt=++generation.current;
    const feed=await loadFeed(owner);
    if(attempt!==generation.current||ownerRef.current!==owner) return;
    const eligible=eligibleSeries(items,feed);
    if(!eligible.length)throw new Error('No currently accessible commentary in this collection. Open a Nugget individually first.');
    setSeriesError('');
    setSeries({owner,ids:eligible.map(n=>n.id)});
    setRepeat(false);
    await play(eligible[0],'commentary',0,true);
  }
  function upcomingIds() {
    if (!currentTrack || !queueActive) return [];
    const index = seriesIds.indexOf(currentTrack.item.id);
    return index >= 0 ? seriesIds.slice(index + 1) : seriesIds.filter(id => id !== currentTrack.item.id);
  }
  async function addToQueue(item: Nugget) {
    if (!currentTrack) { await playSeries([item]); return; }
    const kind = currentTrack.kind;
    const attempt = ++generation.current;
    const feed = await loadFeed(owner);
    if (attempt !== generation.current || ownerRef.current !== owner) return;
    if (!eligibleSeries([item], feed, kind).length) throw new Error('This track is not currently accessible.');
    setSeriesError('');
    setSeries({ owner, ids: [...new Set([currentTrack.item.id, ...upcomingIds(), item.id])] });
  }
  function changeQueue(ids: string[]) {
    generation.current++;
    setSeriesError('');
    setSeries({ owner, ids: currentTrack ? [currentTrack.item.id, ...ids] : [] });
  }
  function removeFromQueue(id: string) { changeQueue(upcomingIds().filter(value => value !== id)); }
  function moveInQueue(id: string, direction: number) {
    const ids = upcomingIds(), index = ids.indexOf(id), next = index + direction;
    if (index < 0 || next < 0 || next >= ids.length) return;
    [ids[index], ids[next]] = [ids[next], ids[index]];
    changeQueue(ids);
  }
  function clearQueue() { changeQueue([]); }
  const finished=useRef(false);
  useEffect(()=>{
    if(!status.didJustFinish){finished.current=false;return;}
    if(finished.current)return;
    finished.current=true;
    if(!currentTrack||!series||series.owner!==owner||repeating)return;
    const index=series.ids.indexOf(currentTrack.item.id);
    if(index<0||index===series.ids.length-1)return;
    const attempt=generation.current;
    void (async()=>{
      try{
        const feed=await loadFeed(owner);
        if(attempt!==generation.current||ownerRef.current!==owner)return;
        const nextId=series.ids[index+1];
        const next=feed.nuggets.find(n=>n.id===nextId);
        const eligible=next?eligibleSeries([next],feed,currentTrack.kind)[0]:undefined;
        if(!eligible){setSeriesError('The next teaching is no longer accessible. Open it individually to continue.');return;}
        await play(eligible,currentTrack.kind,0,true);
      }catch(cause){if(attempt===generation.current&&ownerRef.current===owner)setSeriesError(cause instanceof Error?cause.message:'Could not load the next track.');}
    })();
  },[status.didJustFinish, currentTrack, series, owner, repeating]);
  function toggle() {
    if (!currentTrack) return;
    if (!valid(currentTrack)) { close(); return; }
    generation.current++;
    if (pending.current !== null) pending.current = null;
    if (status.playing) player.pause(); else if (status.duration > 0 && status.currentTime >= status.duration - 0.1) { const attempt = generation.current; void player.seekTo(0).then(() => { if (attempt === generation.current && valid(currentTrack)) player.play(); }).catch(() => {}); } else player.play();
  }
  return <Context.Provider value={{seriesIds,queueActive,addToQueue,removeFromQueue,moveInQueue,clearQueue,seriesError,playSeries,repeating,setRepeat,seek,speed,setSpeed,track:currentTrack,playing:status.playing,currentTime:status.currentTime,duration:status.duration,play,toggle,close}}>{children}</Context.Provider>;
}
export function usePlayback() {
  const value=useContext(Context);if(!value)throw new Error('PlaybackProvider missing');return value;
}
export function MiniPlayer() {
  const {track,playing,toggle,close,currentTime,duration,seriesError}=usePlayback();
  if(!track)return null;
  const percent=duration>0?Math.min(100,Math.max(0,currentTime/duration*100)):0;
  return <View style={styles.container}>
    <View style={styles.row}>
      {!!imageUri(track.item.image) && <Image source={{ uri: imageUri(track.item.image) }} style={styles.art} contentFit="cover" />}
      <Pressable style={styles.titleArea} onPress={()=>router.push('/player')}><Text numberOfLines={1} style={styles.title}>{track.item.title}</Text><Text numberOfLines={1} style={styles.meta}>{track.kind==='musical'?'Musical':'Commentary'} · {track.item.scriptureRef}</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={playing?'Pause':'Play'} onPress={toggle} style={styles.control}><Text style={styles.accent}>{playing?'Ⅱ':'▶'}</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Close audio player" onPress={close} style={styles.control}><Text style={styles.accent}>×</Text></Pressable>
    </View>
    {!!seriesError&&<Text style={styles.meta}>{seriesError}</Text>}
    <View style={styles.progress}><View style={[styles.fill,{width:(percent+'%') as `${number}%`}]}/></View>
  </View>;
}
const styles=StyleSheet.create({container:{backgroundColor:brand.surface,paddingHorizontal:14,paddingVertical:8,borderTopWidth:1,borderTopColor:'#39332C'},row:{flexDirection:'row',alignItems:'center',gap:6},art:{width:40,height:40,borderRadius:5},titleArea:{flex:1,minWidth:0},title:{color:brand.ivory,fontSize:14,fontWeight:'600'},meta:{color:brand.lightMuted,fontSize:11,marginTop:3},control:{height:40,width:40,alignItems:'center',justifyContent:'center'},accent:{color:'#FFC46B',fontSize:20},progress:{height:3,backgroundColor:'#47433C',borderRadius:2,overflow:'hidden'},fill:{height:3,backgroundColor:brand.accent}});
