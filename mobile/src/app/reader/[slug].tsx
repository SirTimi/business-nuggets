import { useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import { useArchive } from '@/lib/archive';
import { teachingText, useTeaching } from '@/lib/teaching';
import { request } from '@/lib/api';
import { serif } from '@/components/archive/ArchiveUI';
import Shell from '@/components/archive/Shell';
import TeachingActions from '@/components/teaching/TeachingActions';
import TeachingText, { SectionTitle } from '@/components/teaching/TeachingText';

export default function ReaderRoute(){const {slug}=useLocalSearchParams<{slug:string}>();return <Reader key={slug} slug={slug||''}/>;}
function Reader({slug}:{slug:string}){
  const archive=useArchive();
  const {session}=useSession();
  const {item,detail,eligible,allowed,busy,error,open,expired}=useTeaching(slug,true);
  const [size,setSize]=useState(16);
  const [progress,setProgress]=useState(0);
  const lastSaved=useRef(-1);
  const scroll=useRef<ScrollView>(null);
  const token=session?.token;
  function record(value:number){
    const rounded=value>=98?100:Math.floor(value/5)*5;
    if(!token||!detail||rounded===lastSaved.current)return;
    lastSaved.current=rounded;
    void request('/history',{token,method:'POST',body:{nuggetId:detail.id,progress:rounded}}).catch(()=>{if(lastSaved.current===rounded)lastSaved.current=-1;});
  }
  return <Shell active="Library"><View style={styles.header}>
    <Pressable accessibilityLabel="Back" onPress={()=>router.canGoBack()?router.back():router.replace('/library')} style={styles.control}><Text style={styles.back}>‹</Text></Pressable>
    <Text numberOfLines={1} style={styles.headerTitle}>{item?.number?'Nugget #'+item.number+' · ':''}Reader</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Change text size" onPress={()=>setSize(value=>value>=22?14:value+2)} style={styles.control}><Text style={styles.font}>T{size>16?'+':''}</Text></Pressable>
  </View>
  <View style={styles.progress}><View style={[styles.fill,{width:(progress+'%') as `${number}%`}]}/></View>
  <ScrollView ref={scroll} contentContainerStyle={styles.content} scrollEventThrottle={200} onScroll={({nativeEvent:e})=>{
    if(!detail)return;const max=e.contentSize.height-e.layoutMeasurement.height;const value=max<=0?100:Math.min(100,Math.max(0,e.contentOffset.y/max*100));setProgress(value);record(value);
  }}>
    {archive.loading&&!item?<ActivityIndicator color={brand.accent}/>:!item?<Text style={styles.body}>{archive.error||'Nugget unavailable.'}</Text>:<>
      <Text accessibilityRole="header" style={[styles.title,{fontSize:size+12,lineHeight:(size+12)*1.25}]}>{item.title}</Text>
      {!detail ? <View style={styles.gate}>{busy?<ActivityIndicator color={brand.accent}/>:<Text style={styles.gateText}>{!eligible?'The full reader is available to Premium members.':expired?'Your access has expired.':!allowed?'This teaching is not available under your current allowance.':'Open the teaching to start reading.'}</Text>}
        {!session&&<Pressable onPress={()=>router.push('/login')} style={styles.button}><Text style={styles.buttonText}>Sign In</Text></Pressable>}
        {!busy&&allowed&&<Pressable onPress={()=>void open()} style={styles.button}><Text style={styles.buttonText}>Open Reader</Text></Pressable>}
        {!!error&&<Text style={styles.error}>{error}</Text>}
      </View>:<>
        {!!teachingText(detail.scriptureText)&&<View style={styles.quoteBlock}><Text style={[styles.quote,{fontSize:size,lineHeight:size*1.65}]}>“{teachingText(detail.scriptureText)}”</Text><Text style={styles.reference}>{detail.scriptureRef}</Text></View>}
        {!!teachingText(detail.keyPrinciple)&&<><SectionTitle>Key Principle</SectionTitle><TeachingText value={detail.keyPrinciple} size={size}/></>}
        {!!teachingText(detail.marketplaceApplication)&&<><SectionTitle>Marketplace Application</SectionTitle><TeachingText value={detail.marketplaceApplication} size={size}/></>}
        {!!teachingText(detail.details)&&<><SectionTitle>Further Teaching</SectionTitle><TeachingText value={detail.details} size={size}/></>}
        {!!detail.practicalActionPlan?.length&&<><SectionTitle>Practical Action Plan</SectionTitle>{detail.practicalActionPlan.map((step,i)=><View key={i} style={styles.step}><Text style={styles.number}>{i+1}.</Text><View style={{flex:1}}><TeachingText value={step} size={size}/></View></View>)}</>}
        {!!detail.challenges?.length&&<><SectionTitle>Business Challenges</SectionTitle>{detail.challenges.map((challenge,i)=><TeachingText key={i} value={challenge} size={size}/>)}</>}
        <SectionTitle>My Study Notes</SectionTitle><TeachingActions key={(session?.user.id||'guest')+':'+detail.id} item={detail}/>
      </>}
    </>}
  </ScrollView></Shell>;
}
const styles=StyleSheet.create({header:{flexDirection:'row',alignItems:'center',paddingHorizontal:12,minHeight:54,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:'#D8CFC1'},headerTitle:{flex:1,textAlign:'center',fontFamily:serif,color:brand.ink,fontSize:14,fontWeight:'600'},control:{width:44,height:44,justifyContent:'center',alignItems:'center'},back:{fontSize:32,color:brand.ink},font:{fontFamily:serif,fontSize:22,color:brand.ink,fontWeight:'700'},progress:{height:3,backgroundColor:'#DDD5C8'},fill:{height:3,backgroundColor:brand.accent},content:{padding:20,paddingBottom:30,gap:16},title:{fontFamily:serif,fontWeight:'700',color:brand.ink},quoteBlock:{borderLeftColor:brand.accent,borderLeftWidth:2,paddingLeft:12,gap:8},quote:{fontFamily:serif,fontStyle:'italic',color:brand.muted},reference:{fontSize:11,fontWeight:'700',color:brand.accentOnCream,textTransform:'uppercase'},body:{color:brand.muted,lineHeight:22},gate:{backgroundColor:brand.surface,padding:16,borderRadius:10,gap:12},gateText:{color:brand.ivory,lineHeight:22},button:{backgroundColor:brand.accent,minHeight:46,borderRadius:8,alignItems:'center',justifyContent:'center'},buttonText:{color:brand.dark,fontWeight:'700'},error:{color:'#F29C9C'},step:{flexDirection:'row',gap:9},number:{color:brand.accentOnCream,fontWeight:'700',fontSize:16}});
