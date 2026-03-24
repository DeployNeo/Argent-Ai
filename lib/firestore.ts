import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";
import type { ChatMessage, ChatThread } from "@/lib/types";

export async function createChat(uid: string, title = "New chat") {
  const db = getFirebaseDb();
  const chatRef = await addDoc(collection(db, "users", uid, "chats"), {
    title,
    updatedAt: serverTimestamp(),
  });
  return chatRef.id;
}

function mapChatDoc(docItem: QueryDocumentSnapshot): ChatThread {
  const data = docItem.data();
  return {
    id: docItem.id,
    title: (data.title as string) ?? "Untitled",
    updatedAt: data.updatedAt?.toMillis?.() ?? Date.now(),
  };
}

function mapMessageDoc(docItem: QueryDocumentSnapshot): ChatMessage {
  const data = docItem.data();
  return {
    id: docItem.id,
    role: data.role as ChatMessage["role"],
    content: (data.content as string) ?? "",
    createdAt: data.createdAt?.toMillis?.() ?? Date.now(),
  };
}

export async function listChats(uid: string): Promise<ChatThread[]> {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "users", uid, "chats"),
    orderBy("updatedAt", "desc"),
  );
  const snap = await getDocs(q);
  return snap.docs.map(mapChatDoc);
}

/** Real-time chat list; pairs with persistent local cache in `lib/firebase/client.ts`. */
export function subscribeChats(
  uid: string,
  onNext: (chats: ChatThread[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(collection(db, "users", uid, "chats"), orderBy("updatedAt", "desc"));
  return onSnapshot(
    q,
    (snap) => onNext(snap.docs.map(mapChatDoc)),
    (err) => onError?.(err instanceof Error ? err : new Error(String(err))),
  );
}

export async function listMessages(uid: string, chatId: string): Promise<ChatMessage[]> {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "users", uid, "chats", chatId, "messages"),
    orderBy("createdAt", "asc"),
  );
  const snap = await getDocs(q);
  return snap.docs.map(mapMessageDoc);
}

/** Real-time messages for one chat. */
export function subscribeMessages(
  uid: string,
  chatId: string,
  onNext: (messages: ChatMessage[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "users", uid, "chats", chatId, "messages"),
    orderBy("createdAt", "asc"),
  );
  return onSnapshot(
    q,
    (snap) => onNext(snap.docs.map(mapMessageDoc)),
    (err) => onError?.(err instanceof Error ? err : new Error(String(err))),
  );
}

export async function saveMessage(
  uid: string,
  chatId: string,
  message: Omit<ChatMessage, "id">,
) {
  const db = getFirebaseDb();
  await addDoc(collection(db, "users", uid, "chats", chatId, "messages"), {
    ...message,
    createdAt: serverTimestamp(),
  });
  await updateDoc(doc(db, "users", uid, "chats", chatId), {
    updatedAt: serverTimestamp(),
  });
}

export async function renameChat(uid: string, chatId: string, title: string) {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "users", uid, "chats", chatId), {
    title,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteMessagesAfterLastUser(uid: string, chatId: string) {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "users", uid, "chats", chatId, "messages"),
    orderBy("createdAt", "asc"),
  );
  const snap = await getDocs(q);
  let lastUserIndex = -1;
  snap.docs.forEach((d, i) => {
    if (d.data().role === "user") lastUserIndex = i;
  });
  const toRemove = snap.docs.slice(lastUserIndex + 1);
  for (let i = 0; i < toRemove.length; i += 400) {
    const batch = writeBatch(db);
    toRemove.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

export async function deleteChat(uid: string, chatId: string) {
  const db = getFirebaseDb();
  const mq = query(collection(db, "users", uid, "chats", chatId, "messages"));
  const messagesSnap = await getDocs(mq);
  for (let i = 0; i < messagesSnap.docs.length; i += 400) {
    const batch = writeBatch(db);
    messagesSnap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  await deleteDoc(doc(db, "users", uid, "chats", chatId));
}

export async function ensureChat(uid: string, chatId: string, title: string) {
  const db = getFirebaseDb();
  await setDoc(
    doc(db, "users", uid, "chats", chatId),
    { title, updatedAt: serverTimestamp() },
    { merge: true },
  );
}
