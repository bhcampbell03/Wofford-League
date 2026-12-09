# ESPN transaction probe

Run: 2026-12-09T18:52:18.008Z

## 2023
Account: alt
- A whole season, no filter: 0 txns; none
- B whole season, all types filter: non-JSON
- C per week 0-18, no filter: 516 txns; DRAFT/EXECUTED=192, FREEAGENT/EXECUTED=103, TRADE_PROPOSAL/CANCELED=14, TRADE_PROPOSAL/PENDING=13, WAIVER/EXECUTED=66, ROSTER/EXECUTED=26, WAIVER/PENDING=16, WAIVER/FAILED_INVALIDPLAYERSOURCE=16, FUTURE_ROSTER/EXECUTED=51, WAIVER/FAILED_ROSTERLIMIT=1, WAIVER/FAILED_PLAYERALREADYDROPPED=1, WAIVER/CANCELED=5, TRADE_DECLINE/EXECUTED=11, TRADE_ACCEPT/EXECUTED=1
- D v1 /communication/ + filter: HTTP 404 application/json;charset=utf-8 len=255 start="{\"messages\":[\"This Communication Group does not exist.\"],\"details\":[{\"message\":\"This Communication Group does not exist.\",\"shortMessage\":\"Th"
- D v2 /communication/ no filter: HTTP 404 application/json;charset=utf-8 len=255 start="{\"messages\":[\"This Communication Group does not exist.\"],\"details\":[{\"message\":\"This Communication Group does not exist.\",\"shortMessage\":\"Th"
- D v3 league path + filter: HTTP 400 application/json;charset=utf-8 len=485 start="{\"messages\":[\"Invalid parameter for 'LeagueFilterParams'.\"],\"cause\":\"Unrecognized field \\\"topics\\\" (class com.espn.fantasy.lm.filter.LeagueA"
- D v4 mTransactions2 + trade-only status filter: HTTP 200 application/json;charset=utf-8 len=2190 start="{\"draftDetail\":{\"drafted\":true,\"inProgress\":false},\"gameId\":1,\"id\":1340392025,\"scoringPeriodId\":8,\"seasonId\":2023,\"segmentId\":0,\"status\":{\"a"
- Trade-type records in C: 39
  - sample: {"type":"TRADE_PROPOSAL","status":"CANCELED","wk":1,"scoringPeriodId":1,"items":[{"type":"TRADE","from":7,"to":3},{"type":"TRADE","from":3,"to":7},{"type":"TRADE","from":7,"to":3}]}
  - sample: {"type":"TRADE_PROPOSAL","status":"PENDING","wk":1,"scoringPeriodId":1,"items":[{"type":"TRADE","from":7,"to":3},{"type":"TRADE","from":3,"to":7},{"type":"TRADE","from":7,"to":3}]}
  - sample: {"type":"TRADE_PROPOSAL","status":"PENDING","wk":2,"scoringPeriodId":2,"items":[{"type":"TRADE","from":11,"to":3},{"type":"TRADE","from":3,"to":11},{"type":"TRADE","from":3,"to":11}]}
- E non-cancelled trade records (25); keys on a TRADE_ACCEPT: ["bidAmount","executionType","id","isActingAsTeamOwner","isLeagueManager","isPending","items","memberId","proposedDate","rating","relatedTransactionId","scoringPeriodId","status","teamId","type","_wk"]
- G item types per record type: {"DRAFT":{"DRAFT":192},"FREEAGENT":{"ADD":103,"DROP":78},"TRADE_PROPOSAL":{"TRADE":89,"DROP":2},"WAIVER":{"ADD":105,"DROP":95},"ROSTER":{"DROP":26,"LINEUP":11},"FUTURE_ROSTER":{"LINEUP":113},"TRADE_DECLINE":{"null":2}}

## 2025
Account: primary
- A whole season, no filter: 1 txns; ROSTER/EXECUTED=1
- B whole season, all types filter: non-JSON
- C per week 0-18, no filter: 1093 txns; ROSTER/EXECUTED=48, DRAFT/EXECUTED=192, FREEAGENT/EXECUTED=182, WAIVER/FAILED_INVALIDPLAYERSOURCE=68, WAIVER/FAILED_ROSTERLIMIT=3, WAIVER/EXECUTED=165, FUTURE_ROSTER/EXECUTED=226, WAIVER/PENDING=23, TRADE_DECLINE/EXECUTED=28, TRADE_PROPOSAL/CANCELED=53, TRADE_ACCEPT/EXECUTED=32, TRADE_PROPOSAL/PENDING=28, WAIVER/CANCELED=21, WAIVER/FAILED_PLAYERALREADYDROPPED=5, TRADE_UPHOLD/EXECUTED=9, TRADE_ACCEPT/undefined=9, WAIVER/FAILED_POSITIONLIMIT=1
- D v1 /communication/ + filter: HTTP 404 application/json;charset=utf-8 len=255 start="{\"messages\":[\"This Communication Group does not exist.\"],\"details\":[{\"message\":\"This Communication Group does not exist.\",\"shortMessage\":\"Th"
- D v2 /communication/ no filter: HTTP 404 application/json;charset=utf-8 len=255 start="{\"messages\":[\"This Communication Group does not exist.\"],\"details\":[{\"message\":\"This Communication Group does not exist.\",\"shortMessage\":\"Th"
- D v3 league path + filter: HTTP 400 application/json;charset=utf-8 len=485 start="{\"messages\":[\"Invalid parameter for 'LeagueFilterParams'.\"],\"cause\":\"Unrecognized field \\\"topics\\\" (class com.espn.fantasy.lm.filter.LeagueA"
- D v4 mTransactions2 + trade-only status filter: HTTP 200 application/json;charset=utf-8 len=7944 start="{\"draftDetail\":{\"drafted\":true,\"inProgress\":false},\"gameId\":1,\"id\":1340392025,\"scoringPeriodId\":8,\"seasonId\":2025,\"segmentId\":0,\"status\":{\"a"
- Trade-type records in C: 159
  - sample: {"type":"TRADE_DECLINE","status":"EXECUTED","wk":3,"scoringPeriodId":3,"items":[]}
  - sample: {"type":"TRADE_PROPOSAL","status":"CANCELED","wk":4,"scoringPeriodId":4,"items":[{"type":"TRADE","from":9,"to":10},{"type":"TRADE","from":10,"to":9},{"type":"TRADE","from":10,"to":9}]}
  - sample: {"type":"TRADE_DECLINE","status":"EXECUTED","wk":4,"scoringPeriodId":4,"items":[]}
- E non-cancelled trade records (106); keys on a TRADE_ACCEPT: ["bidAmount","executionType","id","isActingAsTeamOwner","isLeagueManager","isPending","items","memberId","proposedDate","rating","relatedTransactionId","scoringPeriodId","status","teamId","type","_wk"]
- G item types per record type: {"ROSTER":{"LINEUP":8,"DROP":47},"DRAFT":{"DRAFT":192},"FREEAGENT":{"ADD":182,"DROP":142},"WAIVER":{"ADD":286,"DROP":242},"FUTURE_ROSTER":{"LINEUP":430},"TRADE_PROPOSAL":{"TRADE":242,"DROP":3},"TRADE_ACCEPT":{"TRADE":23,"DROP":15}}

