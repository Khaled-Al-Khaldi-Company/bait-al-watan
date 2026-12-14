export function countdown(date:string,today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Riyadh'}).format(new Date())){
  const days=(Date.parse(date)-Date.parse(today))/86400000;
  if(days<0) return 'تأخر '+(-days)+' يوم';
  if(!days) return 'مستحق اليوم';
  const threshold=[7,30,60,90,180].find(n=>days<=n);
  return (threshold?'تنبيه '+threshold+' يوم · ':'')+'متبقي '+days+' يوم';
}
