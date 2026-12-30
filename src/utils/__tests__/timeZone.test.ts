import { api } from "../../api/client";
import type { Profile } from "../../api/types";
import { deviceTimeZone, syncTimeZone } from "../timeZone";

jest.mock("../../api/client", () => ({ api: { patchMe: jest.fn() } }));
const patchMe = api.patchMe as unknown as jest.Mock;
const here = deviceTimeZone()!;
const other = here === "Asia/Tokyo" ? "America/Lima" : "Asia/Tokyo";
const profile = (timezone: string) => ({ id: "u1", timezone, version: 7 }) as Profile;
beforeEach(() => patchMe.mockReset());

describe("zona horaria del teléfono", () => {
  it("si ya coincide no se envía nada", async () => {
    expect((await syncTimeZone(profile(here))).timezone).toBe(here);
    expect(patchMe).not.toHaveBeenCalled();
  });
  it("si es otra, se avisa al servidor con la versión del perfil", async () => {
    patchMe.mockResolvedValue({ ...profile(here), version: 8 });
    expect(await syncTimeZone(profile(other))).toMatchObject({ timezone: here, version: 8 });
    expect(patchMe).toHaveBeenCalledWith({ timezone: here }, 7);
  });
  it("si falla, se entra igual con el perfil que había", async () => {
    patchMe.mockRejectedValue(new Error("sin red"));
    const p = profile(other);
    expect(await syncTimeZone(p)).toBe(p);
  });
});
