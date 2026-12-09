# Third-party data notices

## Nuzlocke Redux / nuzlocke.app

`src/nuzroutes/nr-*.json` (area order, encounters and boss placement) are built from the route data of Nuzlocke Redux (github.com/Bassel-T/nuzlocke.app), which is distributed under this license:

```
BSD 3-Clause License

Copyright (c) 2021, Diego Ballesteros
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.```

## Drayano's hack documentation

`src/nuzroutes/trainers-*.json` hold only which trainer stands in which area, taken from the trainer documents that ship with Drayano's ROM hacks (Sacred Gold / Storm Silver, Renegade Platinum, Blaze Black / Volt White), as kept in the zhenga8533-archive wiki repositories on GitHub. Credit to Drayano and the document authors.

## pret decompilations

`src/nuzroutes/trainers-em.json` and `trainers-fr.json` hold which trainers each map's scripts start battles with, read from github.com/pret/pokeemerald and github.com/pret/pokefirered (map scripts and `src/data/trainers.h`). Only trainer names, their constants and area names are kept.
