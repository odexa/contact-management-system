/* DASHBOARD PAGE: calculates total, favorite and recently-added counts;
   displays the latest contacts and attaches their view/edit/delete/favorite
   actions. renderCurrent is refreshed after any contact change. */

renderCurrent=()=>{const cs=Store.userContacts(),now=Date.now(),week=7*86400000;$('#totalCount').textContent=cs.length;$('#favoriteCount').textContent=cs.filter(c=>c.isFavorite).length;$('#recentCount').textContent=cs.filter(c=>now-new Date(c.createdAt).getTime()<=week).length;const recent=[...cs].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)).slice(0,6),el=$('#recentContacts');el.innerHTML=recent.map(contactRow).join('');if(!recent.length)renderEmpty(el);bindContactActions(el);};renderCurrent();
