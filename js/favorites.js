/* FAVORITES PAGE: displays only the signed-in user's starred contacts.
   Favorite toggles and other contact actions are connected through the
   shared contact action handlers. */

const list=$('#favoritesList');renderCurrent=()=>{const cs=Store.userContacts().filter(c=>c.isFavorite).sort((a,b)=>(a.firstName+' '+a.lastName).localeCompare(b.firstName+' '+b.lastName));list.innerHTML=cs.map(contactRow).join('');if(!cs.length)renderEmpty(list,'No favorites yet','Star a contact to add it to this list.');bindContactActions(list);};renderCurrent();
