import { useState } from 'react';
import { router } from 'expo-router';
import { Modal, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { brand } from '@/constants/brand';
import { request } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useArchive, type Nugget } from '@/lib/archive';

type Playlist = { id: number; name: string; items?: { nuggetId: string }[] };
type Note = { id: number; title?: string; content: string; nuggetId?: string; updatedAt?: string };

export default function TeachingActions({ item, allowNote = true }: { item: Nugget; allowNote?: boolean }) {
  const { session } = useSession();
  const archive = useArchive();
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [panel,setPanel] = useState<'playlist'|'note'|null>(null);
  const [playlists,setPlaylists] = useState<Playlist[]>([]);
  const [note,setNote] = useState<Note|null>(null);
  const [text,setText] = useState('');
  const [ready,setReady] = useState(false);
  const [name,setName] = useState('');
  const token = session?.token;
  const saved = archive.saved.includes(item.id);
  const auth = () => { if (!token) { router.push('/login'); return false; } return true; };
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setMessage('');
    try { await action(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not complete this action.'); }
    finally { setBusy(false); }
  }
  function bookmark() {
    if (!auth()) return;
    void run(async () => {
      if (archive.savedError) throw new Error('Saved Nuggets could not be loaded. Refresh your library first.');
      await request(saved ? '/saved-nuggets/' + encodeURIComponent(item.id) : '/saved-nuggets', { token, method: saved ? 'DELETE' : 'POST', ...(saved ? {} : { body: { nuggetId: item.id } }) });
      archive.updateSaved(item.id,!saved); setMessage(saved ? 'Removed from Saved.' : 'Nugget saved.');
    });
  }
  function openPanel(value: 'playlist'|'note') {
    if (!auth()) return;
    setPanel(value);setReady(false);setName('');
    void run(async () => {
      if (value === 'playlist') {
        const data = await request<Playlist[]>('/playlists', { token });
        if (!Array.isArray(data)) throw new Error('Could not load playlists.');
        setPlaylists(data);
      } else {
        const data = await request<Note[]>('/notes', { token });
        if (!Array.isArray(data)) throw new Error('Could not load your notes.');
        const existing = data.filter(n => n.nuggetId === item.id).sort((a,b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0] || null;
        setNote(existing);setText(existing?.content || '');
      }
      setReady(true);
    });
  }
  function add(id: number) { void run(async () => { await request('/playlists/'+id+'/items',{token,method:'POST',body:{nuggetId:item.id}});setPanel(null);setMessage('Added to playlist.'); }); }
  function create() { if (!name.trim()) return; void run(async () => {
    const result = await request<Playlist>('/playlists',{token,method:'POST',body:{name:name.trim(),privacy:'private'}});
    if (!result?.id) throw new Error('Could not create playlist.');
    setPlaylists(current => [...current,result]);setName('');
    await request('/playlists/'+result.id+'/items',{token,method:'POST',body:{nuggetId:item.id}});setPanel(null);setMessage('Created playlist and added Nugget.');
  }); }
  function saveNote() { if(!ready || !text.trim())return;void run(async () => {
    const result = await request<Note>('/notes'+(note?'/'+note.id:''),{token,method:note?'PATCH':'POST',body:{title:(note?.title || item.title+' — Study Notes').slice(0,120),content:text.trim(),nuggetId:item.id}});
    if(!result?.id)throw new Error('Could not save your note.');setNote(result);setPanel(null);setMessage('Study notes saved.');
  }); }
  return <View style={styles.wrap}>
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel={saved?'Remove bookmark':'Save Nugget'} disabled={busy} onPress={bookmark} style={styles.action}><Text style={styles.glyph}>{saved?'♥':'♡'}</Text><Text style={styles.label}>{saved?'Saved':'Save'}</Text></Pressable>
      <Pressable disabled={busy} onPress={()=>openPanel('playlist')} style={styles.action}><Text style={styles.glyph}>＋</Text><Text style={styles.label}>Playlist</Text></Pressable>
      {allowNote && <Pressable disabled={busy} onPress={()=>openPanel('note')} style={styles.action}><Text style={styles.glyph}>✎</Text><Text style={styles.label}>Notes</Text></Pressable>}
      <Pressable onPress={()=>void Share.share({message:item.title+'\nhttps://businessnuggets.com.ng/nugget/'+encodeURIComponent(item.slug)}).catch(()=>setMessage('Could not share this Nugget.'))} style={styles.action}><Text style={styles.glyph}>↗</Text><Text style={styles.label}>Share</Text></Pressable>
    </View>
    {!!message&&!panel&&<Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>}
    <Modal visible={!!panel} transparent animationType="slide" onRequestClose={()=>{if(!busy)setPanel(null);}}>
      <View style={styles.overlay}><View style={styles.sheet}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:12}}>
        <View style={styles.sheetHeader}><Text style={styles.title}>{panel==='note'?'My Study Notes':'Add to Playlist'}</Text><Pressable disabled={busy} onPress={()=>setPanel(null)} style={styles.close}><Text style={styles.glyph}>×</Text></Pressable></View>
        {busy&&!ready?<Text style={styles.message}>Loading…</Text>:ready&&panel==='playlist'?<>
          {playlists.map(list=><Pressable key={list.id} disabled={busy} onPress={()=>add(list.id)} style={styles.listRow}><Text style={styles.listName}>{list.name}</Text><Text style={styles.glyph}>{list.items?.some(x=>x.nuggetId===item.id)?'✓':'+'}</Text></Pressable>)}
          <TextInput accessibilityLabel="New playlist name" value={name} onChangeText={setName} placeholder="New playlist name" placeholderTextColor={brand.muted} maxLength={120} style={styles.input}/>
          <Pressable disabled={busy||!name.trim()} onPress={create} style={styles.button}><Text style={styles.buttonText}>Create & Add</Text></Pressable>
        </>:ready&&panel==='note'?<>
          <TextInput accessibilityLabel="Study notes" multiline value={text} onChangeText={setText} editable={!busy} maxLength={10000} placeholder="Write your notes here…" placeholderTextColor={brand.muted} style={[styles.input,styles.note]}/>
          <Pressable disabled={busy||!text.trim()} onPress={saveNote} style={styles.button}><Text style={styles.buttonText}>{busy?'Saving…':'Save Notes'}</Text></Pressable>
        </>:<Pressable disabled={busy} onPress={()=>panel&&openPanel(panel)}><Text style={styles.message}>Retry</Text></Pressable>}
        {!!message&&<Text accessibilityRole="alert" style={styles.message}>{message}</Text>}
      </ScrollView></View></View>
    </Modal>
  </View>;
}
const styles=StyleSheet.create({wrap:{gap:7},actions:{flexDirection:'row',justifyContent:'space-between',backgroundColor:brand.surface,borderRadius:9,padding:6},action:{flex:1,alignItems:'center',justifyContent:'center',minHeight:48,gap:3},glyph:{color:'#FFC46B',fontSize:22},label:{color:brand.ivory,fontSize:11},message:{color:brand.accentOnCream,fontSize:13,lineHeight:19},overlay:{flex:1,backgroundColor:'rgba(0,0,0,.6)',justifyContent:'flex-end'},sheet:{backgroundColor:brand.cream,borderTopLeftRadius:18,borderTopRightRadius:18,padding:20,paddingBottom:30,maxHeight:'83%'},sheetHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},title:{color:brand.ink,fontSize:21,fontWeight:'700'},close:{width:44,height:44,alignItems:'center',justifyContent:'center',backgroundColor:brand.surface,borderRadius:8},listRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',backgroundColor:brand.surface,padding:12,borderRadius:7,minHeight:48},listName:{color:brand.ivory,flex:1},input:{color:brand.ink,backgroundColor:'#FFFDF8',borderColor:'#C8BAA5',borderWidth:1,borderRadius:8,padding:12,minHeight:48},note:{minHeight:150,textAlignVertical:'top'},button:{backgroundColor:brand.accent,borderRadius:8,minHeight:48,alignItems:'center',justifyContent:'center'},buttonText:{color:brand.dark,fontWeight:'700'}});
