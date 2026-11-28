import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { useArchive, topicLabel } from '@/lib/archive';
import { normalize, slugify, topicUnits } from '@/lib/discovery';
import { ArchiveState, Chip, NuggetCard, serif } from '@/components/archive/ArchiveUI';
import { Back, DiscoveryRow, Empty, FollowButton } from '@/components/archive/DiscoveryUI';
import Shell from '@/components/archive/Shell';

export default function TopicRoute(){const {slug,kind}=useLocalSearchParams<{slug:string;kind?:string}>();return <TopicDetail key={slug+':'+kind} slug={slug||''} kind={kind}/>;}
function TopicDetail({slug,kind}:{slug:string;kind?:string}){
  const {categories,topics,nuggets}=useArchive();
  const category=kind==='category'?categories.find(c=>c.slug===slug):undefined;
  const topic=topics.find(t=>t.slug===slug);
  const fallback=nuggets.find(n=>slugify(n.topic||'')===slug);
  const record=category||topic||categories.find(c=>c.slug===slug)|| (fallback?{id:-1,name:fallback.topic,slug,nuggetCount:0}:undefined);
  const isCategory=!!record&&categories.some(c=>c===record);
  const units=record?topicUnits(record,isCategory,topics,nuggets):[];
  const [filter,setFilter]=useState('');
  const subtopics=isCategory?topics.filter(t=>t.categoryId===record?.id).map(t=>t.name):[...new Set(units.map(n=>n.tag).filter((tag):tag is string=>!!tag&&normalize(tag)!==normalize(record?.name||'')))];
  const selected=filter?units.filter(n=>normalize(isCategory?n.topic:n.tag||'')===normalize(filter)):units;
  const featured=selected.find(n=>n.featured)||selected[0];
  const remaining=selected.filter(n=>n.id!==featured?.id);
  return <Shell active="Library"><ArchiveState><ScrollView contentContainerStyle={styles.content}>
    <Back label="Topics"/>
    {record?<><Text accessibilityRole="header" style={styles.title}>{topicLabel(record.name)}</Text><Text style={styles.description}>{'description' in record&&record.description?record.description:'Explore biblical business wisdom, practical principles and marketplace applications connected to '+topicLabel(record.name)+'.'}</Text>
      <FollowButton kind="Topic" value={record.name}/>
      {subtopics.length>0&&<><Text style={styles.label}>EXPLORE SUBTOPICS</Text><View style={styles.chips}><Chip label="All" active={!filter} onPress={()=>setFilter('')}/>{subtopics.map(name=><Chip key={name} label={topicLabel(name)} active={name===filter} onPress={()=>setFilter(name)}/>)}</View></>}
      {featured&&<><Text style={styles.accentLabel}>FEATURED NUGGET</Text><NuggetCard item={featured} variant="featured"/></>}
      <Text style={styles.label}>{filter?topicLabel(filter).toUpperCase():'ALL NUGGETS IN '+topicLabel(record.name).toUpperCase()}</Text>
      {remaining.length?remaining.map(item=><DiscoveryRow key={item.id} item={item}/>):!featured?<Empty>No published Nuggets in this topic yet.</Empty>:<Empty>No additional Nuggets in this selection.</Empty>}
    </>:<Empty>Topic unavailable.</Empty>}
  </ScrollView></ArchiveState></Shell>;
}
const styles=StyleSheet.create({content:{padding:16,paddingBottom:28,gap:12},title:{fontFamily:serif,fontSize:29,lineHeight:36,fontWeight:'700',color:brand.ink},description:{color:brand.muted,fontSize:14,lineHeight:22},label:{color:brand.muted,fontSize:11,fontWeight:'700',letterSpacing:.8,marginTop:9},accentLabel:{color:brand.accentOnCream,fontSize:11,fontWeight:'700',letterSpacing:.8,marginTop:9},chips:{flexDirection:'row',flexWrap:'wrap',gap:7}});
