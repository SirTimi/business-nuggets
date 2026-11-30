import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { request } from './api';

export type Note = { id: number; title?: string | null; content: string; nuggetId?: string | null; createdAt?: string; updatedAt?: string };
export type Playlist = { id: number; name: string; description?: string; shareToken?: string; createdAt?: string; items?: { id: number; nuggetId: string }[] };

export function useMemberList<T>(path: string, token: string) {
  const [items,setItems]=useState<T[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const version=useRef(0);
  const reload=useCallback(async()=>{
    const current=++version.current;
    setLoading(true);setError('');
    try{
      const data=await request<T[]>(path,{token});
      if(!Array.isArray(data))throw Error('Invalid response.');
      if(current===version.current)setItems(data);
    }catch(cause){if(current===version.current)setError(cause instanceof Error?cause.message:'Could not load your workspace.');}
    finally{if(current===version.current)setLoading(false);}
  },[path,token]);
  useFocusEffect(useCallback(()=>{void reload();return()=>{version.current++;};},[reload]));
  return {items,loading,error,reload};
}
export function dateLabel(value?: string) {
  if(!value)return '';
  const date=new Date(value);
  return Number.isFinite(date.getTime())?date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'';
}
