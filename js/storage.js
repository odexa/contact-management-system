/* =====================================================================
   STORAGE MODULE — all browser persistence is centralized in this file.
   read/write: safely parse and save JSON in LocalStorage.
   users/contacts/categories/session: retrieve each stored collection.
   saveUsers/saveContacts/saveCategories: persist updated collections.
   setSession/getSession/clearSession: remember or end the signed-in user.
   currentUser/userContacts: enforce per-account contact separation.
   saveContact/deleteContact: create/update or remove one contact record.
   uid: generate unique record IDs; seedCategories: install default groups.
   ===================================================================== */

/* Centralized LocalStorage access. This is a browser-only academic demo. */
const Store = (() => {
  const KEYS = { users: 'contactly_users_v1', contacts: 'contactly_contacts_v1', categories: 'contactly_categories_v1', session: 'contactly_session_v1' };
  function read(key, fallback) { try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; } catch (e) { console.warn('Invalid local data for', key); return fallback; } }
  function write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { console.error(e); alert('Could not save data. Browser storage may be full.'); return false; } }
  const users = () => read(KEYS.users, []);
  const contacts = () => read(KEYS.contacts, []);
  const categories = () => read(KEYS.categories, ['Family','Friends','Classmates','Work','Business','Others']);
  const session = () => read(KEYS.session, null);
  function saveUsers(v){return write(KEYS.users,v)} function saveContacts(v){return write(KEYS.contacts,v)} function saveCategories(v){return write(KEYS.categories,v)}
  function setSession(userId, remember){ const s={userId,createdAt:new Date().toISOString()}; if(remember) write(KEYS.session,s); else { sessionStorage.setItem(KEYS.session,JSON.stringify(s)); localStorage.removeItem(KEYS.session); } }
  function getSession(){ try{return JSON.parse(sessionStorage.getItem(KEYS.session)||'null') || session();}catch{return session();} }
  function clearSession(){localStorage.removeItem(KEYS.session);sessionStorage.removeItem(KEYS.session);}
  function currentUser(){const s=getSession();return s ? users().find(u=>u.id===s.userId)||null:null;}
  function userContacts(userId=currentUser()?.id){return contacts().filter(c=>c.userId===userId);}
  function saveContact(contact){const all=contacts(),i=all.findIndex(c=>c.id===contact.id);if(i>=0)all[i]=contact;else all.push(contact);return saveContacts(all);}
  function deleteContact(id){return saveContacts(contacts().filter(c=>c.id!==id));}
  function uid(){return (crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(16).slice(2));}
  function seedCategories(){if(!localStorage.getItem(KEYS.categories))saveCategories(['Family','Friends','Classmates','Work','Business','Others']);}
  seedCategories();
  return {users,contacts,categories,session,getSession,setSession,clearSession,currentUser,userContacts,saveUsers,saveContacts,saveCategories,saveContact,deleteContact,uid};
})();
