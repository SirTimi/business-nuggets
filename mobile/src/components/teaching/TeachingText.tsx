import { StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { teachingText } from '@/lib/teaching';
import { serif } from '@/components/archive/ArchiveUI';

export default function TeachingText({ value, size = 15, preview = false }: { value?: string | null; size?: number; preview?: boolean }) {
  const blocks = teachingText(value).split(/\n{2,}/).filter(Boolean);
  if (!blocks.length) return null;
  return <View style={styles.blocks}>{(preview ? blocks.slice(0,2) : blocks).map((block,index) =>
    <Text key={index} numberOfLines={preview ? 5 : undefined} style={[styles.text,{fontSize:size,lineHeight:size*1.65}]}>{block.split(/(\*\*[^*]+\*\*)/g).map((part,i) => part.startsWith('**') && part.endsWith('**') ? <Text key={i} style={{fontWeight:'700'}}>{part.slice(2,-2)}</Text> : part)}</Text>)}</View>;
}
export function SectionTitle({ children }: { children: string }) { return <Text style={styles.heading}>{children}</Text>; }
const styles=StyleSheet.create({blocks:{gap:13},text:{color:brand.ink},heading:{fontFamily:serif,fontSize:20,fontWeight:'700',color:brand.accentOnCream,marginTop:6}});
