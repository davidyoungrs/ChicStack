import React, { createContext, useContext, useEffect, useState } from 'react';
import { auth, db } from '../lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, onSnapshot, query, where, orderBy, doc, getDoc, setDoc } from 'firebase/firestore';
import { ClothingItem, WornRecord, UserProfile } from '../types';

interface AppContextType {
  user: User | null;
  profile: UserProfile | null;
  clothes: ClothingItem[];
  history: WornRecord[];
  loading: boolean;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [clothes, setClothes] = useState<ClothingItem[]>([]);
  const [history, setHistory] = useState<WornRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const userDocRef = doc(db, 'users', u.uid);
        // Listen to profile
        const unsubProfile = onSnapshot(userDocRef, (snap) => {
          if (snap.exists()) {
            setProfile(snap.data() as UserProfile);
          } else {
            const newProfile: UserProfile = {
              id: u.uid,
              email: u.email || '',
              name: u.displayName || '',
              avatarUrl: u.photoURL || '',
              stylePreference: 'female',
              createdAt: new Date().toISOString(),
            };
            setDoc(userDocRef, newProfile);
          }
        });

        // Listen to clothes
        const clothesQuery = query(collection(db, `users/${u.uid}/clothes`), orderBy('createdAt', 'desc'));
        const unsubClothes = onSnapshot(clothesQuery, (snap) => {
          setClothes(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as ClothingItem)));
        });

        // Listen to history
        const historyQuery = query(collection(db, `users/${u.uid}/history`), orderBy('date', 'desc'));
        const unsubHistory = onSnapshot(historyQuery, (snap) => {
          setHistory(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as WornRecord)));
        });

        setLoading(false);
        return () => {
          unsubProfile();
          unsubClothes();
          unsubHistory();
        };
      } else {
        setProfile(null);
        setClothes([]);
        setHistory([]);
        setLoading(false);
      }
    });
  }, []);

  return (
    <AppContext.Provider value={{ user, profile, clothes, history, loading }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
};
