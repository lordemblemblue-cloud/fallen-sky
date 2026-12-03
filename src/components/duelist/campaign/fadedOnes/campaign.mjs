// Isolated Faded Ones campaign contract, not registered with the live mission engine.
// Story beats from owner discussion and uploaded level. Positions in authored Z-up metres.
// Coordinates and all adapter events require actual traversal / authority validation before activation.
export const CAMPAIGN_ID = "faded-ones";
function makeStages(raw){return Object.freeze(raw.map(([id,mission,title,objective,event,at,patch,checkpoint])=>Object.freeze({id,mission,title,objective,event,at:at&&Object.freeze(at),patch:Object.freeze(patch),checkpoint:checkpoint&&Object.freeze(checkpoint)})))}
export const STAGES = makeStages([
  [
    "briefing",
    "M1",
    "Clinic flashback",
    "Finish the briefing before deployment.",
    "briefingEnded",
    null,
    {},
    null
  ],
  [
    "entry",
    "M1",
    "Enter the facility",
    "Open the reinforced personnel entrance.",
    "entranceAuthorized",
    [
      -10,
      18,
      0
    ],
    {
      "entranceOpen": true
    },
    [
      -10,
      -4,
      0
    ]
  ],
  [
    "vent",
    "M1",
    "Enter the ventilation system",
    "Open the primary grille and climb inside.",
    "primaryVentOpened",
    [
      -8.6,
      50.3,
      0
    ],
    {
      "ventOpen": true
    },
    [
      -10,
      49,
      0
    ]
  ],
  [
    "hangar",
    "M1",
    "Reach the main hangar",
    "Traverse the ducts and descend from the maintenance ledge.",
    "hangarReached",
    [
      8,
      42.5,
      0
    ],
    {},
    [
      -10,
      49,
      0
    ]
  ],
  [
    "shipment",
    "M1",
    "Investigate the shipment",
    "Overhear the conversation about Crane and Codefen.",
    "conversationFinished",
    [
      51,
      44,
      0
    ],
    {},
    [
      8,
      42.5,
      0
    ]
  ],
  [
    "disguise",
    "M1",
    "Acquire guard disguises",
    "Equip the Commander and Aya with guard disguises.",
    "bothDisguised",
    [
      18,
      56,
      0
    ],
    {
      "disguised": true
    },
    [
      18,
      56,
      0
    ]
  ],
  [
    "admin",
    "M1",
    "Access administration",
    "Reach the upper walkway and open the administrative access door.",
    "adminAuthorized",
    [
      2,
      62,
      7.2
    ],
    {
      "adminOpen": true
    },
    [
      2.8,
      36,
      0
    ]
  ],
  [
    "adminVent",
    "M1",
    "Find the elevator",
    "Open the secondary vent and reach the service elevator.",
    "adminVentOpened",
    [
      17,
      62,
      7.2
    ],
    {
      "adminVentOpen": true
    },
    [
      4,
      62,
      7.2
    ]
  ],
  [
    "elevator",
    "M1",
    "Take the service elevator",
    "Board the cabin and request the upper floor.",
    "elevatorBoarded",
    [
      34,
      62,
      7.2
    ],
    {
      "elevatorUpper": true
    },
    [
      29,
      62,
      7.2
    ]
  ],
  [
    "upper",
    "M1",
    "Reach the executive level",
    "Remain aboard until the elevator reaches Z +12 m.",
    "elevatorArrived",
    [
      34,
      62,
      12
    ],
    {},
    [
      29,
      62,
      7.2
    ]
  ],
  [
    "office",
    "M1",
    "Enter Crane's office",
    "Authorize the executive doorway.",
    "officeAuthorized",
    [
      67,
      61.5,
      12
    ],
    {
      "officeOpen": true
    },
    [
      38,
      62,
      12
    ]
  ],
  [
    "intel",
    "M1",
    "Download intelligence",
    "Complete the terminal download; trigger the alarm.",
    "intelDownloadFinished",
    [
      83,
      55,
      12
    ],
    {
      "intelDownloaded": true,
      "lockdown": true
    },
    [
      70,
      61.5,
      12
    ]
  ],
  [
    "window",
    "M1",
    "Escape through the window",
    "Open the escape section and start the scripted aerial transition.",
    "windowEscapeStarted",
    [
      94.5,
      52,
      12
    ],
    {
      "windowOpen": true
    },
    [
      83,
      51,
      12
    ]
  ],
  [
    "landing",
    "M1",
    "Reach the landing platform",
    "Finish the descent; Mission 2 begins at the same location.",
    "platformLanded",
    [
      75,
      -24,
      0
    ],
    {
      "hangarOpen": true
    },
    [
      83,
      51,
      12
    ]
  ],
  [
    "reentry",
    "M2",
    "Return with Aya",
    "Enter the main hangar together.",
    "crewReentered",
    [
      46,
      3,
      0
    ],
    {},
    [
      75,
      -24,
      0
    ]
  ],
  [
    "combat",
    "M2",
    "Clear the hangar",
    "Defeat the required hostile encounter groups.",
    "encounterCleared",
    null,
    {
      "damaged": true,
      "codefenGateOpen": true
    },
    [
      46,
      3,
      0
    ]
  ],
  [
    "case",
    "M2",
    "Open the Codefen case",
    "Locate the marked sample case.",
    "sampleCaseOpened",
    [
      84.5,
      48.5,
      0
    ],
    {
      "sampleCaseOpen": true
    },
    [
      46,
      3,
      0
    ]
  ],
  [
    "sample",
    "M2",
    "Recover Codefen",
    "Collect the removable sample into mission inventory.",
    "sampleAcquired",
    [
      84.5,
      48.5,
      0
    ],
    {
      "sampleCollected": true
    },
    [
      46,
      3,
      0
    ]
  ],
  [
    "aircraft",
    "M2",
    "Return to extraction",
    "Complete the friendly-aircraft encounter.",
    "aircraftEncounterFinished",
    [
      32,
      -24,
      0
    ],
    {},
    [
      75,
      -24,
      0
    ]
  ],
  [
    "aya",
    "M2",
    "Extract Aya",
    "Confirm Aya has boarded the friendly aircraft.",
    "ayaBoarded",
    [
      32,
      -24,
      0
    ],
    {},
    [
      75,
      -24,
      0
    ]
  ],
  [
    "bike",
    "M2",
    "Mount the hover motorcycle",
    "Mount the escape vehicle in the garage.",
    "bikeMounted",
    [
      104.5,
      -37,
      0.14
    ],
    {
      "garageOpen": true
    },
    [
      75,
      -24,
      0
    ]
  ],
  [
    "pursuit",
    "M2",
    "Escape the facility",
    "Complete the ordered ramp and road checkpoints.",
    "pursuitFinished",
    [
      414,
      71,
      -12
    ],
    {},
    [
      104.5,
      -37,
      0
    ]
  ],
  [
    "rendezvous",
    "M2",
    "Reach the rendezvous",
    "Dismount and report mission completion.",
    "rendezvousReached",
    [
      414,
      71,
      -12
    ],
    {},
    [
      104.5,
      -37,
      0
    ]
  ]
]);
export const PURSUIT_CHECKPOINTS = Object.freeze([[118,-37,0],[198,-37,-12],[314,-37,-12],[314,71,-12],[414,71,-12]].map(Object.freeze));
export const INITIAL_WORLD = Object.freeze({entranceOpen:false,ventOpen:false,disguised:false,adminOpen:false,adminVentOpen:false,elevatorUpper:false,officeOpen:false,intelDownloaded:false,lockdown:false,windowOpen:false,hangarOpen:false,damaged:false,codefenGateOpen:false,sampleCaseOpen:false,sampleCollected:false,garageOpen:false});
export function createCampaign(){return {stageIndex:0,status:"live",world:{...INITIAL_WORLD},pursuitIndex:0,history:[]}}
export function campaignView(state){return {status:state.status,stage:STAGES[state.stageIndex]??null,world:{...state.world},pursuitIndex:state.pursuitIndex,total:STAGES.length}}
function near(position,target,radius=3){return Array.isArray(position)&&position.length===3&&position.every(Number.isFinite)&&Math.hypot(position[0]-target[0],position[1]-target[1],position[2]-target[2])<=radius}
export function dispatchCampaign(state,event){
 if(state.status!=="live"||!event||typeof event.type!=="string")return {ok:false,state,reason:"inactive"};
 const stage=STAGES[state.stageIndex]; if(!stage)return {ok:false,state,reason:"invalid-stage"};
 // Only a trusted simulation adapter may call this. Never accept browser/network-supplied objective events as authority.
 if(stage.id==="pursuit"&&event.type==="pursuitCheckpoint"){
  const target=PURSUIT_CHECKPOINTS[state.pursuitIndex];
  if(!target||!near(event.position,target,7)||event.index!==state.pursuitIndex)return {ok:false,state,reason:"checkpoint-order-or-distance"};
  return {ok:true,state:{...state,pursuitIndex:state.pursuitIndex+1}};
 }
 if(event.type!==stage.event)return {ok:false,state,reason:"unexpected-event"};
 if(stage.at&&!near(event.position,stage.at,stage.id==="hangar"?4:3))return {ok:false,state,reason:"out-of-range"};
 if(stage.id==="pursuit"&&state.pursuitIndex!==PURSUIT_CHECKPOINTS.length)return {ok:false,state,reason:"checkpoints-incomplete"};
 if(stage.id==="combat"&&event.requiredEnemiesRemaining!==0)return {ok:false,state,reason:"encounter-not-cleared"};
 if(stage.id==="disguise"&&(event.commander!==true||event.aya!==true))return {ok:false,state,reason:"both-disguises-required"};
 if(stage.id==="upper"&&(event.cabinAtUpper!==true||event.riderAboard!==true))return {ok:false,state,reason:"elevator-not-arrived"};
 const stageIndex=state.stageIndex+1;
 return {ok:true,state:{...state,stageIndex,status:stageIndex===STAGES.length?"complete":"live",world:{...state.world,...stage.patch},history:[...state.history,stage.id]}};
}
export function restartStage(state){
 if(state.status!=="live")return null;
 const stage=STAGES[state.stageIndex]; if(!stage)return null;
 // Replay completed idempotent world patches instead of trusting arbitrary serialized world flags.
 let world={...INITIAL_WORLD}; for(let i=0;i<state.stageIndex;i++)world={...world,...STAGES[i].patch};
 return {state:{...state,world,pursuitIndex:stage.id==="pursuit"?0:state.pursuitIndex},checkpoint:stage.checkpoint};
}
