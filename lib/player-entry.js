import {connect} from './db.js';
import {collegeContext} from './college-context.js';

// Read-only, tenant-scoped lookup. V1-only learners retain their existing entry.
export async function v2PlayerHome(user,{legacy=false,findEnrollment}={}){
  if(legacy||!user||user.role!=='GAMER'||user.active===false||user.mustChangePassword)return null;
  if(findEnrollment)return await findEnrollment(user)?'/bub-v2/day1':null;
  const connected=await connect(),connection=collegeContext()?.connection||connected.connection||connected;
  const scope={cohortId:user.cohortId||'alpha',programmeId:'codewild-bub-v2',programmeVersion:2};
  const rows=await connection.db.collection('cwBubV2Enrollment').aggregate([
    {$match:{...scope,userId:user._id}},
    {$lookup:{from:'cwBubV2Run',localField:'runId',foreignField:'_id',as:'run'}},
    {$match:{run:{$elemMatch:{...scope,state:{$ne:"DELETED"}}}}},{$limit:1},{$project:{_id:1}}
  ]).toArray();
  return rows.length?'/bub-v2/day1':null;
}
export const v2EntryUser=user=>({_id:user._id,name:user.name,role:user.role,cohortId:user.cohortId,authVersion:user.authVersion,...(collegeContext()?.college?{collegeId:collegeContext().college._id}:{})});
