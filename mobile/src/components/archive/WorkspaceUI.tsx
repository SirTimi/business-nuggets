import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { serif } from './ArchiveUI';
export function WorkspaceHeader({title,action,onAction}:{title:string;action?:string;onAction?:()=>void}){
 return <View style={styles.header}><Text accessibilityRole="header" style={styles.title}>{title}</Text>{action&&onAction&&<Pressable accessibilityRole="button" accessibilityLabel={action} onPress={onAction} style={styles.action}><Text style={styles.accent}>{action}</Text></Pressable>}</View>;
}
export function WorkspaceGuest({message}:{message:string}){return <View style={styles.guest}><Text style={styles.text}>{message}</Text><Pressable style={styles.primary} onPress={()=>router.push('/login')}><Text style={styles.primaryText}>Sign In</Text></Pressable></View>;}
export function WorkspaceStatus({loading,error,reload}:{loading:boolean;error:string;reload:()=>void}){
 return loading?<ActivityIndicator color={brand.accent}/>:error?<View style={{gap:8}}><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Pressable onPress={reload}><Text style={styles.link}>Try again</Text></Pressable></View>:null;
}
const styles=StyleSheet.create({header:{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:16,paddingVertical:12,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:'#D8CFC1'},title:{flex:1,fontFamily:serif,fontSize:28,fontWeight:'700',color:brand.ink},action:{minHeight:44,minWidth:44,paddingHorizontal:12,alignItems:'center',justifyContent:'center',backgroundColor:brand.surface,borderRadius:8},accent:{color:'#FFC46B',fontWeight:'700'},guest:{padding:20,gap:16},text:{color:brand.muted,lineHeight:22},primary:{backgroundColor:brand.accent,minHeight:48,borderRadius:8,alignItems:'center',justifyContent:'center'},primaryText:{color:brand.dark,fontWeight:'700'},error:{color:'#9B2929',lineHeight:20},link:{color:brand.accentOnCream,fontWeight:'700'}});
