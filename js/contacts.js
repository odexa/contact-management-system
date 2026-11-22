/* CONTACTS PAGE: reads the optional recent=1 URL flag, loads category options,
   opens the add form, and dynamically searches/filters/sorts the user's own
   contacts. Search covers name, email, phone and company. */

const list=$('#contactsList'),search=$('#searchInput'),filter=$('#categoryFilter'),sort=$('#sortSelect'),recentOnly=new URLSearchParams(location.search).get('recent')==='1';if(recentOnly)$('#contactsTitle').textContent='Recently added';
filter.innerHTML += Store.categories().map(c=>`<option>${escapeHtml(c)}</option>`).join('');
$('#addContactBtn').onclick=()=>openContactForm();if(new URLSearchParams(location.search).get('action')==='add')openContactForm();
function renderContacts(){let cs=Store.userContacts();if(recentOnly)cs=cs.filter(c=>Date.now()-new Date(c.createdAt).getTime()<30*86400000);const q=search.value.toLowerCase();cs=cs.filter(c=>[c.firstName,c.lastName,c.email,c.phone,c.company].join(' ').toLowerCase().includes(q));if(filter.value)cs=cs.filter(c=>c.category===filter.value);const s=sort.value;cs.sort((a,b)=>s==='az'?(`${a.firstName} ${a.lastName}`).localeCompare(`${b.firstName} ${b.lastName}`):s==='za'?(`${b.firstName} ${b.lastName}`).localeCompare(`${a.firstName} ${a.lastName}`):s==='oldest'?new Date(a.createdAt)-new Date(b.createdAt):new Date(b.createdAt)-new Date(a.createdAt));list.innerHTML=cs.map(contactRow).join('');if(!cs.length)renderEmpty(list,'No matching contacts','Try another search or add a new contact.');bindContactActions(list);}
renderCurrent=renderContacts;[search,filter,sort].forEach(x=>x.addEventListener('input',renderContacts));renderContacts();
