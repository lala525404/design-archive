import { configuredTeamHandler } from "../server/team-work";

export default {
  fetch(request: Request) {
    const handler = configuredTeamHandler();
    return handler ? handler(request) : Response.json({ error: "팀 계정과 공용 저장소가 아직 연결되지 않았어요." }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  },
};
