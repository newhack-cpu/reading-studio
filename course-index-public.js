'use strict';
(function(root){
 if(root.studyDeck?.meta?.edition==='cet4')return;
 const date=new Date(Date.now()+28800000).toISOString().slice(0,10);
 const data={format:'studynote-course-index',schemaVersion:2,visibility:'public',planVersion:'offline',days:[{date,dayType:'teaching',coreGoal:'同步私人课表后查看当天安排',specialNote:'请在同步设置中刷新私有课表。未同步也可使用晨读。',lessons:[],windows:[],morningVocabMinutes:30}]};
 root.COURSE_INDEX_PUBLIC=data;
 if(typeof module!=='undefined'&&module.exports)module.exports=data;
})(typeof window!=='undefined'?window:globalThis);
