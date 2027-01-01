import { createContext, useContext, useEffect, useSyncExternalStore, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import type { DraftStore } from './draftStore';
const Context=createContext<DraftStore|null>(null);
export function RouteDraftProvider({store,children}:PropsWithChildren<{store:DraftStore}>){
 useEffect(()=>{void store.hydrate();const subscription=AppState.addEventListener('change',next=>{if(next!=='active')void store.flush().catch(()=>undefined);});return()=>subscription.remove();},[store]);
 return <Context.Provider value={store}>{children}</Context.Provider>;
}
export function useDraftStore(){const store=useContext(Context);if(!store)throw Error('Missing RouteDraftProvider');return store;}
export function useDraftState(){const store=useDraftStore();return useSyncExternalStore(store.subscribe,store.snapshot,store.snapshot);}
