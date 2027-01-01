import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  SectionList,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DependenciesContext } from '../../bootstrap/providers';
import type { Stop } from '../../domain/models';
import { useDraftState, useDraftStore } from '../route/state/RouteDraftProvider';
import { DraftRecovery } from '../route/components/DraftRecovery';
import { AnchoredPackageEditor } from '../route/components/AnchoredPackageEditor';
import { createStopsQuery, type StopsQueryState } from './state/stopsQuery';
import { buildSections } from './sections';
import { StopRow } from './components/StopRow';
import { AlphabetIndex } from './components/AlphabetIndex';
import { colors, fontFamilies } from '../../shared/theme/tokens';
import { SelectedStopsBar } from './components/SelectedStopsBar';

export function StopsScreen() {
  const { stopsRepository } = useContext(DependenciesContext);
  const insets = useSafeAreaInsets();
  const store = useDraftStore();
  const state = useDraftState();
  const { draft } = state;
  const query = useMemo(() => createStopsQuery(stopsRepository), [stopsRepository]);
  const [result, setResult] = useState<StopsQueryState>({
    q: '',
    dataQuery: null,
    loading: true,
    error: null,
    items: [],
  });
  const [text, setText] = useState('');
  const [browse, setBrowse] = useState<Stop[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const list = useRef<SectionList<Stop>>(null);
  const viewport = useRef<View>(null);
  const listOffset = useRef(0);
  const target = useRef<{
    index: number;
    section: ReturnType<typeof buildSections>[number];
  } | null>(null);
  const attempts = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const locked = ['created', 'unknown', 'submitting'].includes(draft.submission.status);
  const cancelJump = () => {
    target.current = null;
    if (retryTimer.current) clearTimeout(retryTimer.current);
  };
  useEffect(() => {
    if (locked) return;
    const unsub = query.subscribe((s) => {
      setResult(s);
      if (s.dataQuery === '' && !s.loading && !s.error) setBrowse(s.items);
    });
    return () => {
      unsub();
      query.dispose();
    };
  }, [query, locked]);
  useEffect(() => {
    if (!locked) query.search(text);
  }, [locked, query, text]);
  const sections = useMemo(
    () => buildSections(result.dataQuery === text ? result.items : text === '' ? browse : []),
    [result.dataQuery, result.items, text, browse],
  );
  useEffect(() => cancelJump, [sections, locked]);
  const dispatch = (action: Parameters<typeof store.dispatch>[0]) => {
    void store.dispatch(action).catch(() => undefined);
  };
  const confirm = (message: string, action: () => void) =>
    Alert.alert('Confirm change', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', style: 'destructive', onPress: action },
    ]);
  const remove = (id: string) => {
    const entry = draft.stops.find((x) => x.stop.id === id);
    if (!entry) return;
    const action = () => dispatch({ type: 'remove', id });
    if (entry.instructions.trim()) confirm('This removes the instruction for this stop.', action);
    else action();
  };
  const pick = (stop: Stop) => {
    setEditing(null);
    const existing = draft.stops.find((x) => x.stop.id === stop.id);
    if (existing && draft.mode === 'multi') {
      remove(stop.id);
      return;
    }
    const replaced =
      draft.mode === 'one' && draft.stops[0]?.stop.id !== stop.id ? draft.stops[0] : undefined;
    const action = () => dispatch({ type: 'select', stop });
    if (replaced?.instructions.trim())
      confirm('This replaces the selected stop and its instruction.', action);
    else action();
  };
  const setMode = (mode: 'one' | 'multi') => {
    const action = () => dispatch({ type: 'setMode', mode });
    if (mode === 'one' && draft.stops.length > 1)
      confirm('Only the first selected stop will remain.', action);
    else action();
  };
  const scroll = (i: number) => {
    cancelJump();
    if (!sections[i]) return;
    target.current = { index: i, section: sections[i] };
    attempts.current = 0;
    list.current?.scrollToLocation({
      sectionIndex: i,
      itemIndex: 0,
      animated: true,
      viewPosition: 0,
    });
  };
  if (state.hydration !== 'ready') return <View style={{flex:1,paddingTop:insets.top}}><DraftRecovery /></View>;
  if (locked)
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, padding: 20, paddingTop: insets.top + 20, gap: 16 }}>
        <Text
          accessibilityRole="header"
          style={{ fontFamily: fontFamilies.strong, fontSize: 20, color: colors.text }}
        >
          {draft.submission.status === 'created'
            ? 'Route created'
            : draft.submission.status === 'unknown'
              ? 'The route may have been created. Retrying may create a duplicate.'
              : 'Sending route…'}
        </Text>
        {draft.submission.status === 'created' && <Text>{draft.submission.routeId}</Text>}
        <Text>Editing is locked. View route status for details and next steps.</Text>
        {state.persistenceError && (
          <Pressable onPress={() => void store.retrySave().catch(() => undefined)}>
            <Text accessibilityRole="alert">Unable to save draft. Tap to retry.</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/instructions')}
          style={{ backgroundColor: colors.accent, borderRadius: 12, padding: 16 }}
        >
          <Text style={{ color: 'white', textAlign: 'center' }}>View route status</Text>
        </Pressable>
      </View>
    );
  return (
    <View onTouchStart={() => { if (editing) setEditing(null); }} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ backgroundColor: 'white', paddingTop: insets.top }}>
        <View style={{ flexDirection:'row', alignItems:'center', paddingHorizontal:14, paddingVertical:18, gap:12 }}>
          <View style={{ width:44, height:44, borderRadius:11, backgroundColor:colors.accent, justifyContent:'center', alignItems:'center' }}><View style={{width:24,height:24,borderWidth:2,borderColor:"white",borderRadius:12,alignItems:"center",justifyContent:"center"}}><View style={{width:7,height:7,borderRadius:4,backgroundColor:"white"}} /></View></View>
          <View style={{flex:1}}><Text style={{fontFamily:fontFamilies.strong,fontSize:20,color:colors.text}}>Morning route</Text><Text style={{fontFamily:fontFamilies.body,fontSize:12,color:colors.mutedText}}>{draft.stops.reduce((n,x)=>n+x.packages,0)} packages | {draft.stops.length} stops</Text></View>
        </View>
        <View style={{flexDirection:'row',height:48,borderBottomWidth:1,borderBottomColor:colors.border}}>
          <View style={{flex:1,alignItems:'center',justifyContent:'center',borderBottomWidth:3,borderBottomColor:colors.accent}}><Text style={{fontFamily:fontFamilies.strong,color:colors.accent}}>Stops</Text></View>
          <Pressable accessibilityRole="button" accessibilityState={{disabled:!draft.stops.length}} disabled={!draft.stops.length} onPress={()=>router.push('/instructions')} style={{flex:1,alignItems:'center',justifyContent:'center'}}><Text style={{fontFamily:fontFamilies.medium,color:colors.mutedText}}>Instructions</Text></Pressable>
        </View>
      </View>
      <View style={{ padding: 14, gap: 10, backgroundColor:'#EEF1F3' }}>
        <View style={{ flexDirection: 'row', backgroundColor:'white', borderWidth:1,borderColor:colors.border,borderRadius:12,padding:4 }}>
          {(['one', 'multi'] as const).map((mode) => (
            <Pressable key={mode} accessibilityRole="radio" accessibilityState={{checked:draft.mode===mode}} onPress={() => setMode(mode)} style={{flex:1,minHeight:52,alignItems:'center',justifyContent:'center',borderRadius:9,backgroundColor:draft.mode===mode?colors.accent:'white'}}>
              {mode==='multi' && <View style={{position:'absolute',top:-5,left:0,backgroundColor:'#FFE9A3',borderRadius:10,paddingHorizontal:7}}><Text style={{fontSize:10,fontFamily:fontFamilies.strong,color:colors.text}}>New</Text></View>}
              <Text style={{fontFamily:fontFamilies.strong,color:draft.mode===mode?'white':colors.text,fontSize:15}}>{mode==='one'?'One stop':'Multi-stop route'}</Text>
              <Text style={{fontFamily:fontFamilies.body,color:draft.mode===mode?'white':colors.mutedText,fontSize:11}}>{mode==='one'?'Single delivery':'Several stops'}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{flexDirection:'row',alignItems:'center',backgroundColor:'white',borderWidth:1,borderColor:colors.border,borderRadius:12,paddingHorizontal:14}}>
          <TextInput value={text} onChangeText={(v)=>{setEditing(null);cancelJump();setText(v);}} placeholder="Search by name, street, or phone" placeholderTextColor={colors.mutedText} style={{flex:1,minHeight:48,fontFamily:fontFamilies.body,fontSize:14,color:colors.text}} />
          <View style={{width:18,height:18,borderWidth:2,borderColor:colors.mutedText,borderRadius:9,marginRight:5}}><View style={{position:"absolute",width:8,height:2,backgroundColor:colors.mutedText,transform:[{rotate:"45deg"}],right:-6,bottom:-3}} /></View>
        </View>
        {state.persistenceError && (
          <Pressable onPress={() => void store.retrySave().catch(() => undefined)}>
            <Text style={{ color: '#a00' }}>Unable to save draft. Tap to retry.</Text>
          </Pressable>
        )}
      </View>
      <View ref={viewport} collapsable={false} style={{ flex: 1, flexDirection: 'row', backgroundColor:'#EEF1F3' }}>
        <AlphabetIndex titles={sections.map((s) => s.title)} onSelect={scroll} />
        <SectionList
          ref={list}
          sections={sections}
          keyExtractor={(item) => item.id}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={() => setEditing(null)}
          onScroll={event => { listOffset.current = event.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={16}
          contentContainerStyle={{paddingBottom: editing ? 220 : 0}}
          initialNumToRender={50}
          onScrollToIndexFailed={(info) => {
            const jump = target.current;
            if (!jump || sections[jump.index] !== jump.section || attempts.current >= 2) return;
            attempts.current++;
            list.current
              ?.getScrollResponder()
              ?.scrollTo({ y: Math.max(0, info.averageItemLength * info.index), animated: false });
            if (retryTimer.current) clearTimeout(retryTimer.current);
            retryTimer.current = setTimeout(() => {
              if (
                target.current !== jump ||
                list.current?.props.sections[jump.index] !== jump.section
              )
                return;
              list.current.scrollToLocation({
                sectionIndex: jump.index,
                itemIndex: 0,
                animated: false,
              });
            }, 200);
          }}
          renderSectionHeader={({ section }) => (
            <Text style={{ fontFamily:fontFamilies.strong, paddingHorizontal:14,paddingVertical:8, color: '#6B7C8A',backgroundColor:'#EEF1F3' }}>
              {section.title}
            </Text>
          )}
          renderItem={({ item }) => {
            const found = draft.stops.find((x) => x.stop.id === item.id);
            return (
              <View>
              <StopRow
                stop={item}
                selected={!!found}
                packages={found?.packages ?? 1}
                onSelect={() => pick(item)}
                onQuantity={() => setEditing(item.id)}
              />
              {editing === item.id && found && <AnchoredPackageEditor key={item.id} viewport={viewport} onOverflow={amount => list.current?.getScrollResponder()?.scrollTo({y: listOffset.current + amount, animated:true})} stop={found.stop} value={found.packages} onCancel={() => setEditing(null)} onSave={packages => { dispatch({ type: 'setPackages', id:item.id, packages }); setEditing(null); }} />}

              </View>
            );
          }}
          ListEmptyComponent={!result.loading && !result.error ? <Text>No stop found</Text> : null}
        />
      </View>
      {result.loading && <ActivityIndicator accessibilityLabel="Loading stops" />}
      {result.error && (
        <Pressable onPress={() => query.search(text)} style={{ padding: 12 }}>
          <Text>Unable to load stops. Retry</Text>
        </Pressable>
      )}
      <SelectedStopsBar
        stops={draft.stops}
        onRemove={remove}
        onContinue={() => router.push('/instructions')}
      />

    </View>
  );
}
