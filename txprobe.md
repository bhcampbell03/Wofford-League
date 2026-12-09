# ESPN transaction probe

Run: 2026-12-09T18:51:11.142Z

## 2022
Account: alt
- A whole season, no filter: 0 txns; none
- B whole season, all types filter: non-JSON
- C per week 0-18, no filter: 732 txns; DRAFT/EXECUTED=192, ROSTER/EXECUTED=28, TRADE_PROPOSAL/CANCELED=53, TRADE_DECLINE/EXECUTED=13, FREEAGENT/EXECUTED=132, WAIVER/EXECUTED=101, FUTURE_ROSTER/EXECUTED=111, WAIVER/FAILED_INVALIDPLAYERSOURCE=35, WAIVER/CANCELED=21, WAIVER/PENDING=22, TRADE_PROPOSAL/PENDING=11, WAIVER/FAILED_PLAYERALREADYDROPPED=3, TRADE_ACCEPT/EXECUTED=7, TRADE_ACCEPT/undefined=2, WAIVER/FAILED_ROSTERLIMIT=1
- D activity feed: non-JSON
- Trade-type records in C: 86
  - sample: {"type":"TRADE_PROPOSAL","status":"CANCELED","wk":1,"scoringPeriodId":1,"items":[{"type":"TRADE","from":4,"to":1},{"type":"TRADE","from":4,"to":1},{"type":"TRADE","from":1,"to":4},{"type":"TRADE","from":1,"to":4}]}
  - sample: {"type":"TRADE_DECLINE","status":"EXECUTED","wk":1,"scoringPeriodId":1,"items":[]}
  - sample: {"type":"TRADE_PROPOSAL","status":"CANCELED","wk":1,"scoringPeriodId":1,"items":[{"type":"TRADE","from":1,"to":4},{"type":"TRADE","from":1,"to":4},{"type":"TRADE","from":4,"to":1},{"type":"TRADE","from":4,"to":1}]}
- E non-cancelled trade records (33); keys on a TRADE_ACCEPT: ["bidAmount","executionType","id","isActingAsTeamOwner","isLeagueManager","isPending","items","memberId","proposedDate","rating","relatedTransactionId","scoringPeriodId","status","teamId","type","_wk"]
- G item types per record type: {"DRAFT":{"DRAFT":192},"ROSTER":{"DROP":28,"LINEUP":9},"TRADE_PROPOSAL":{"TRADE":231},"FREEAGENT":{"ADD":132,"DROP":104},"WAIVER":{"ADD":183,"DROP":168},"FUTURE_ROSTER":{"LINEUP":276},"TRADE_ACCEPT":{"DROP":2,"TRADE":2}}

## 2023
Account: alt
- A whole season, no filter: 0 txns; none
- B whole season, all types filter: non-JSON
- C per week 0-18, no filter: 516 txns; DRAFT/EXECUTED=192, FREEAGENT/EXECUTED=103, TRADE_PROPOSAL/CANCELED=14, TRADE_PROPOSAL/PENDING=13, WAIVER/EXECUTED=66, ROSTER/EXECUTED=26, WAIVER/PENDING=16, WAIVER/FAILED_INVALIDPLAYERSOURCE=16, FUTURE_ROSTER/EXECUTED=51, WAIVER/FAILED_ROSTERLIMIT=1, WAIVER/FAILED_PLAYERALREADYDROPPED=1, WAIVER/CANCELED=5, TRADE_DECLINE/EXECUTED=11, TRADE_ACCEPT/EXECUTED=1
- D activity feed: non-JSON
- Trade-type records in C: 39
  - sample: {"type":"TRADE_PROPOSAL","status":"CANCELED","wk":1,"scoringPeriodId":1,"items":[{"type":"TRADE","from":7,"to":3},{"type":"TRADE","from":3,"to":7},{"type":"TRADE","from":7,"to":3}]}
  - sample: {"type":"TRADE_PROPOSAL","status":"PENDING","wk":1,"scoringPeriodId":1,"items":[{"type":"TRADE","from":7,"to":3},{"type":"TRADE","from":3,"to":7},{"type":"TRADE","from":7,"to":3}]}
  - sample: {"type":"TRADE_PROPOSAL","status":"PENDING","wk":2,"scoringPeriodId":2,"items":[{"type":"TRADE","from":11,"to":3},{"type":"TRADE","from":3,"to":11},{"type":"TRADE","from":3,"to":11}]}
- E non-cancelled trade records (25); keys on a TRADE_ACCEPT: ["bidAmount","executionType","id","isActingAsTeamOwner","isLeagueManager","isPending","items","memberId","proposedDate","rating","relatedTransactionId","scoringPeriodId","status","teamId","type","_wk"]
- G item types per record type: {"DRAFT":{"DRAFT":192},"FREEAGENT":{"ADD":103,"DROP":78},"TRADE_PROPOSAL":{"TRADE":89,"DROP":2},"WAIVER":{"ADD":105,"DROP":95},"ROSTER":{"DROP":26,"LINEUP":11},"FUTURE_ROSTER":{"LINEUP":113},"TRADE_DECLINE":{"null":2}}

## 2024
Account: primary
- A whole season, no filter: 0 txns; none
- B whole season, all types filter: non-JSON
- C per week 0-18, no filter: 560 txns; DRAFT/EXECUTED=192, WAIVER/EXECUTED=74, TRADE_PROPOSAL/CANCELED=7, TRADE_PROPOSAL/PENDING=2, WAIVER/FAILED_INVALIDPLAYERSOURCE=20, FREEAGENT/EXECUTED=130, FUTURE_ROSTER/EXECUTED=81, ROSTER/EXECUTED=22, TRADE_DECLINE/EXECUTED=5, WAIVER/PENDING=15, WAIVER/CANCELED=3, WAIVER/FAILED_ROSTERLIMIT=5, TRADE_ACCEPT/undefined=2, TRADE_ACCEPT/EXECUTED=2
- D activity feed: non-JSON
- Trade-type records in C: 18
  - sample: {"type":"TRADE_PROPOSAL","status":"CANCELED","wk":1,"scoringPeriodId":1,"items":[{"type":"TRADE","from":3,"to":1},{"type":"TRADE","from":1,"to":3},{"type":"TRADE","from":1,"to":3},{"type":"TRADE","from":1,"to":3}]}
  - sample: {"type":"TRADE_PROPOSAL","status":"PENDING","wk":1,"scoringPeriodId":1,"items":[{"type":"TRADE","from":3,"to":1},{"type":"TRADE","from":1,"to":3},{"type":"TRADE","from":1,"to":3},{"type":"TRADE","from":1,"to":3}]}
  - sample: {"type":"TRADE_DECLINE","status":"EXECUTED","wk":2,"scoringPeriodId":2,"items":[]}
- E non-cancelled trade records (11); keys on a TRADE_ACCEPT: ["bidAmount","executionType","id","isActingAsTeamOwner","isLeagueManager","isPending","items","memberId","proposedDate","rating","relatedTransactionId","scoringPeriodId","teamId","type","_wk"]
- G item types per record type: {"DRAFT":{"DRAFT":192},"WAIVER":{"ADD":117,"DROP":103},"TRADE_PROPOSAL":{"TRADE":31,"DROP":6},"FREEAGENT":{"ADD":130,"DROP":109},"FUTURE_ROSTER":{"LINEUP":157},"ROSTER":{"DROP":22,"LINEUP":4},"TRADE_ACCEPT":{"DROP":2}}

