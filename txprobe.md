# ESPN transaction probe

Run: 2026-12-09T18:49:42.440Z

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
  - F accept 6e6740 EXECUTED sp=5 date=2022-10-04 -> proposal NOT FOUND
  - F accept e9c03f EXECUTED sp=5 date=2022-10-04 -> proposal NOT FOUND
  - F accept e7b6d6 undefined sp=6 date=2022-10-17 -> proposal NOT FOUND
  - F accept 4adafe EXECUTED sp=8 date=2022-10-26 -> proposal NOT FOUND
  - F accept 1edf2e EXECUTED sp=8 date=2022-10-25 -> proposal NOT FOUND
  - F accept 61440b undefined sp=13 date=2022-12-06 -> proposal TRADE_PROPOSAL/PENDING items=2 teams=3,6
  - F accept 13668a EXECUTED sp=13 date=2022-12-01 -> proposal NOT FOUND
  - F accept bc80f7 EXECUTED sp=14 date=2022-12-06 -> proposal NOT FOUND
  - F accept 349a9a EXECUTED sp=14 date=2022-12-06 -> proposal TRADE_PROPOSAL/PENDING items=2 teams=3,6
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
  - F accept f0d9d7 EXECUTED sp=7 date=2023-10-20 -> proposal NOT FOUND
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
  - F accept 34ca19 undefined sp=4 date=2024-10-01 -> proposal NOT FOUND
  - F accept c37c88 EXECUTED sp=9 date=2024-10-30 -> proposal NOT FOUND
  - F accept 820f20 undefined sp=11 date=2024-11-19 -> proposal NOT FOUND
  - F accept 00280e EXECUTED sp=14 date=2024-12-04 -> proposal NOT FOUND
- G item types per record type: {"DRAFT":{"DRAFT":192},"WAIVER":{"ADD":117,"DROP":103},"TRADE_PROPOSAL":{"TRADE":31,"DROP":6},"FREEAGENT":{"ADD":130,"DROP":109},"FUTURE_ROSTER":{"LINEUP":157},"ROSTER":{"DROP":22,"LINEUP":4},"TRADE_ACCEPT":{"DROP":2}}

## 2025
Account: primary
- A whole season, no filter: 1 txns; ROSTER/EXECUTED=1
- B whole season, all types filter: non-JSON
- C per week 0-18, no filter: 1093 txns; ROSTER/EXECUTED=48, DRAFT/EXECUTED=192, FREEAGENT/EXECUTED=182, WAIVER/FAILED_INVALIDPLAYERSOURCE=68, WAIVER/FAILED_ROSTERLIMIT=3, WAIVER/EXECUTED=165, FUTURE_ROSTER/EXECUTED=226, WAIVER/PENDING=23, TRADE_DECLINE/EXECUTED=28, TRADE_PROPOSAL/CANCELED=53, TRADE_ACCEPT/EXECUTED=32, TRADE_PROPOSAL/PENDING=28, WAIVER/CANCELED=21, WAIVER/FAILED_PLAYERALREADYDROPPED=5, TRADE_UPHOLD/EXECUTED=9, TRADE_ACCEPT/undefined=9, WAIVER/FAILED_POSITIONLIMIT=1
- D activity feed: non-JSON
- Trade-type records in C: 159
  - sample: {"type":"TRADE_DECLINE","status":"EXECUTED","wk":3,"scoringPeriodId":3,"items":[]}
  - sample: {"type":"TRADE_PROPOSAL","status":"CANCELED","wk":4,"scoringPeriodId":4,"items":[{"type":"TRADE","from":9,"to":10},{"type":"TRADE","from":10,"to":9},{"type":"TRADE","from":10,"to":9}]}
  - sample: {"type":"TRADE_DECLINE","status":"EXECUTED","wk":4,"scoringPeriodId":4,"items":[]}
- E non-cancelled trade records (106); keys on a TRADE_ACCEPT: ["bidAmount","executionType","id","isActingAsTeamOwner","isLeagueManager","isPending","items","memberId","proposedDate","rating","relatedTransactionId","scoringPeriodId","status","teamId","type","_wk"]
  - F accept 694559 EXECUTED sp=4 date=2025-09-23 -> proposal NOT FOUND
  - F accept 996027 EXECUTED sp=4 date=2025-09-23 -> proposal TRADE_PROPOSAL/PENDING items=3 teams=2,3
  - F accept b3c7e4 EXECUTED sp=4 date=2025-09-23 -> proposal TRADE_PROPOSAL/PENDING items=3 teams=2,3
  - F accept 1d2db7 EXECUTED sp=4 date=2025-09-23 -> proposal NOT FOUND
  - F accept 958ffa EXECUTED sp=4 date=2025-09-23 -> proposal NOT FOUND
  - F accept 79fc5c EXECUTED sp=5 date=2025-10-02 -> proposal NOT FOUND
  - F accept 1f2859 EXECUTED sp=6 date=2025-10-09 -> proposal NOT FOUND
  - F accept 8c72fc EXECUTED sp=6 date=2025-10-09 -> proposal NOT FOUND
  - F accept 87c8a9 EXECUTED sp=6 date=2025-10-08 -> proposal NOT FOUND
  - F accept aeb4a6 EXECUTED sp=6 date=2025-10-07 -> proposal NOT FOUND
  - F accept 80dff7 EXECUTED sp=7 date=2025-10-16 -> proposal NOT FOUND
  - F accept 36e877 EXECUTED sp=7 date=2025-10-16 -> proposal TRADE_PROPOSAL/PENDING items=2 teams=1,3
  - F accept 2f0556 EXECUTED sp=7 date=2025-10-16 -> proposal TRADE_PROPOSAL/PENDING items=2 teams=1,3
  - F accept 1b7699 EXECUTED sp=7 date=2025-10-14 -> proposal NOT FOUND
  - F accept 3eac36 EXECUTED sp=8 date=2025-10-21 -> proposal NOT FOUND
  - F accept 630188 EXECUTED sp=8 date=2025-10-25 -> proposal TRADE_PROPOSAL/PENDING items=6 teams=1,3,0
  - F accept 64791c EXECUTED sp=8 date=2025-10-23 -> proposal NOT FOUND
  - F accept e36dc2 EXECUTED sp=8 date=2025-10-23 -> proposal NOT FOUND
  - F accept 267817 EXECUTED sp=8 date=2025-10-21 -> proposal NOT FOUND
  - F accept de3da3 EXECUTED sp=8 date=2025-10-25 -> proposal TRADE_PROPOSAL/PENDING items=6 teams=1,3,0
  - F accept 9fd5a8 EXECUTED sp=9 date=2025-10-29 -> proposal NOT FOUND
  - F accept 3d1c18 EXECUTED sp=10 date=2025-11-04 -> proposal NOT FOUND
  - F accept 3f2454 EXECUTED sp=10 date=2025-11-04 -> proposal NOT FOUND
  - F accept 701939 EXECUTED sp=10 date=2025-11-04 -> proposal TRADE_PROPOSAL/PENDING items=2 teams=12,3
  - F accept e0cff9 EXECUTED sp=10 date=2025-11-04 -> proposal TRADE_PROPOSAL/PENDING items=2 teams=12,3
  - F accept 0700f9 EXECUTED sp=11 date=2025-11-11 -> proposal TRADE_PROPOSAL/PENDING items=2 teams=12,3
  - F accept 854071 EXECUTED sp=11 date=2025-11-12 -> proposal NOT FOUND
  - F accept ca5810 EXECUTED sp=11 date=2025-11-11 -> proposal TRADE_PROPOSAL/PENDING items=2 teams=12,3
  - F accept 9a9922 EXECUTED sp=11 date=2025-11-13 -> proposal NOT FOUND
  - F accept 56dfcb undefined sp=12 date=2025-11-18 -> proposal NOT FOUND
  - F accept e974dd undefined sp=13 date=2025-11-26 -> proposal NOT FOUND
  - F accept cf08db undefined sp=13 date=2025-11-26 -> proposal TRADE_PROPOSAL/PENDING items=3 teams=2,3
  - F accept 1fd508 undefined sp=13 date=2025-11-27 -> proposal NOT FOUND
  - F accept 1e228c undefined sp=13 date=2025-11-26 -> proposal NOT FOUND
  - F accept d4014f EXECUTED sp=13 date=2025-11-26 -> proposal TRADE_PROPOSAL/PENDING items=3 teams=2,3
  - F accept de4172 undefined sp=14 date=2025-12-03 -> proposal NOT FOUND
  - F accept 63d9d7 undefined sp=14 date=2025-12-03 -> proposal NOT FOUND
  - F accept df1572 EXECUTED sp=14 date=2025-12-03 -> proposal NOT FOUND
  - F accept 2b1d33 undefined sp=14 date=2025-12-02 -> proposal NOT FOUND
  - F accept e37528 EXECUTED sp=14 date=2025-12-03 -> proposal NOT FOUND
  - F accept 1f9dfa undefined sp=14 date=2025-12-03 -> proposal NOT FOUND
- G item types per record type: {"ROSTER":{"LINEUP":8,"DROP":47},"DRAFT":{"DRAFT":192},"FREEAGENT":{"ADD":182,"DROP":142},"WAIVER":{"ADD":286,"DROP":242},"FUTURE_ROSTER":{"LINEUP":430},"TRADE_PROPOSAL":{"TRADE":242,"DROP":3},"TRADE_ACCEPT":{"TRADE":23,"DROP":15}}

## 2026
Account: primary
- A whole season, no filter: 58 txns; FUTURE_ROSTER/EXECUTED=3, WAIVER/CANCELED=2, FREEAGENT/EXECUTED=5, ROSTER/EXECUTED=26, WAIVER/EXECUTED=12, TRADE_PROPOSAL/CANCELED=4, TRADE_UPHOLD/EXECUTED=1, TRADE_ACCEPT/undefined=1, WAIVER/FAILED_INVALIDPLAYERSOURCE=1, WAIVER/PENDING=3
- B whole season, all types filter: non-JSON
- C per week 0-18, no filter: 1891 txns; FUTURE_ROSTER/EXECUTED=211, WAIVER/CANCELED=45, FREEAGENT/EXECUTED=171, ROSTER/EXECUTED=780, WAIVER/EXECUTED=143, TRADE_PROPOSAL/CANCELED=116, TRADE_UPHOLD/EXECUTED=23, TRADE_ACCEPT/undefined=33, WAIVER/FAILED_INVALIDPLAYERSOURCE=51, WAIVER/PENDING=34, DRAFT/EXECUTED=192, TRADE_DECLINE/EXECUTED=36, WAIVER/FAILED_PLAYERALREADYDROPPED=12, TRADE_PROPOSAL/PENDING=25, TRADE_ACCEPT/EXECUTED=12, TRADE_VETO/EXECUTED=3, WAIVER/FAILED_ROSTERLIMIT=2, WAIVER/FAILED_TRADE_RESERVED=1, TRADE_ACCEPT/CANCELED=1
- D activity feed: non-JSON
- Trade-type records in C: 249
  - sample: {"type":"TRADE_PROPOSAL","status":"CANCELED","wk":0,"scoringPeriodId":14,"items":[{"type":"TRADE","from":10,"to":4},{"type":"TRADE","from":10,"to":4},{"type":"TRADE","from":4,"to":10}]}
  - sample: {"type":"TRADE_UPHOLD","status":"EXECUTED","wk":0,"scoringPeriodId":14,"items":[]}
  - sample: {"type":"TRADE_PROPOSAL","status":"CANCELED","wk":0,"scoringPeriodId":14,"items":[{"type":"TRADE","from":10,"to":4},{"type":"TRADE","from":10,"to":4},{"type":"TRADE","from":4,"to":10},{"type":"TRADE","from":4,"to":10}]}
- E non-cancelled trade records (132); keys on a TRADE_ACCEPT: ["bidAmount","executionType","id","isActingAsTeamOwner","isLeagueManager","isPending","items","memberId","proposedDate","rating","relatedTransactionId","scoringPeriodId","teamId","type","_wk"]
  - F accept 41d091 undefined sp=14 date=2026-12-09 -> proposal NOT FOUND
  - F accept 49b930 undefined sp=2 date=2026-09-18 -> proposal NOT FOUND
  - F accept 3a5871 EXECUTED sp=3 date=2026-09-24 -> proposal NOT FOUND
  - F accept 85c3ba undefined sp=3 date=2026-09-23 -> proposal NOT FOUND
  - F accept 49da79 undefined sp=3 date=2026-09-28 -> proposal NOT FOUND
  - F accept d72125 EXECUTED sp=3 date=2026-09-24 -> proposal NOT FOUND
  - F accept 7d0e25 undefined sp=3 date=2026-09-25 -> proposal NOT FOUND
  - F accept c74d97 undefined sp=4 date=2026-09-30 -> proposal NOT FOUND
  - F accept 85cdca EXECUTED sp=4 date=2026-09-29 -> proposal NOT FOUND
  - F accept a2d9f9 undefined sp=4 date=2026-10-03 -> proposal NOT FOUND
  - F accept 5ca725 undefined sp=5 date=2026-10-06 -> proposal NOT FOUND
  - F accept 483268 undefined sp=5 date=2026-10-12 -> proposal TRADE_PROPOSAL/PENDING items=2 teams=1,3
  - F accept 9a46a8 undefined sp=5 date=2026-10-06 -> proposal NOT FOUND
  - F accept adf630 EXECUTED sp=6 date=2026-10-13 -> proposal TRADE_PROPOSAL/PENDING items=2 teams=1,3
  - F accept 5deaf1 undefined sp=6 date=2026-10-19 -> proposal NOT FOUND
  - F accept d20f9b undefined sp=6 date=2026-10-15 -> proposal NOT FOUND
  - F accept 348beb EXECUTED sp=7 date=2026-10-23 -> proposal TRADE_PROPOSAL/PENDING items=2 teams=3,12
  - F accept 2b9f2e undefined sp=7 date=2026-10-22 -> proposal TRADE_PROPOSAL/PENDING items=2 teams=3,12
  - F accept 36810f EXECUTED sp=8 date=2026-10-28 -> proposal NOT FOUND
  - F accept 3df290 EXECUTED sp=8 date=2026-10-28 -> proposal NOT FOUND
  - F accept e80529 undefined sp=8 date=2026-10-29 -> proposal NOT FOUND
  - F accept 9f43f2 undefined sp=8 date=2026-10-29 -> proposal NOT FOUND
  - F accept bd5531 undefined sp=8 date=2026-10-30 -> proposal NOT FOUND
  - F accept d46cfd undefined sp=9 date=2026-11-09 -> proposal NOT FOUND
  - F accept e15712 undefined sp=9 date=2026-11-08 -> proposal NOT FOUND
  - F accept 1094c4 undefined sp=9 date=2026-11-06 -> proposal NOT FOUND
  - F accept 14460b undefined sp=9 date=2026-11-04 -> proposal NOT FOUND
  - F accept 1d390d undefined sp=9 date=2026-11-04 -> proposal NOT FOUND
  - F accept 65b8c4 undefined sp=9 date=2026-11-03 -> proposal NOT FOUND
  - F accept 0582ef EXECUTED sp=10 date=2026-11-10 -> proposal NOT FOUND
  - F accept 895ece EXECUTED sp=10 date=2026-11-10 -> proposal NOT FOUND
  - F accept 98007a undefined sp=10 date=2026-11-10 -> proposal NOT FOUND
  - F accept c07625 undefined sp=10 date=2026-11-16 -> proposal NOT FOUND
  - F accept 05caf7 undefined sp=10 date=2026-11-16 -> proposal TRADE_PROPOSAL/PENDING items=4 teams=10,3
  - F accept 321e89 undefined sp=10 date=2026-11-15 -> proposal TRADE_PROPOSAL/PENDING items=2 teams=2,3
  - F accept 53647e undefined sp=10 date=2026-11-16 -> proposal NOT FOUND
  - F accept 98d600 undefined sp=10 date=2026-11-11 -> proposal NOT FOUND
  - F accept bc6372 undefined sp=11 date=2026-11-17 -> proposal NOT FOUND
  - F accept d9016f EXECUTED sp=11 date=2026-11-17 -> proposal TRADE_PROPOSAL/PENDING items=4 teams=10,3
  - F accept b6f1ef EXECUTED sp=11 date=2026-11-17 -> proposal TRADE_PROPOSAL/PENDING items=2 teams=2,3
  - F accept f74331 undefined sp=12 date=2026-11-25 -> proposal NOT FOUND
  - F accept 5ed2d4 EXECUTED sp=13 date=2026-12-04 -> proposal NOT FOUND
  - F accept b211ed undefined sp=13 date=2026-12-02 -> proposal NOT FOUND
  - F accept 8fc0f3 undefined sp=13 date=2026-12-04 -> proposal TRADE_PROPOSAL/PENDING items=5 teams=9,3,0
  - F accept 8a06af CANCELED sp=13 date=2026-12-04 -> proposal TRADE_PROPOSAL/PENDING items=5 teams=9,3,0
  - F accept 40097f undefined sp=13 date=2026-12-02 -> proposal NOT FOUND
- G item types per record type: {"FUTURE_ROSTER":{"LINEUP":416},"WAIVER":{"ADD":288,"DROP":249},"FREEAGENT":{"ADD":171,"DROP":127},"ROSTER":{"LINEUP":1619,"DROP":50},"TRADE_PROPOSAL":{"TRADE":516,"DROP":4},"TRADE_ACCEPT":{"DROP":7,"TRADE":37},"DRAFT":{"DRAFT":192},"TRADE_DECLINE":{"null":1}}

