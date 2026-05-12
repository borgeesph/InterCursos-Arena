import assert from "node:assert/strict";
import {
  getDefaultViewForRole,
  getRoleLabel,
  normalizeRole,
  roleCan,
  roleHasAccess,
  USER_ROLES
} from "./permissions.js";

assert.equal(normalizeRole("committee"), USER_ROLES.organizer);
assert.equal(normalizeRole("director"), USER_ROLES.sportsDirector);
assert.equal(normalizeRole("TECNICO"), USER_ROLES.guest);

assert.equal(getRoleLabel("organizer"), "Organizador");
assert.equal(getDefaultViewForRole("athlete"), "perfil");
assert.equal(getDefaultViewForRole("sportsDirector"), "times");

assert.equal(roleHasAccess("committee", "organizer"), true);
assert.equal(roleHasAccess("sportsDirector", "athlete,organizer"), false);

assert.equal(roleCan("organizer", "championships:manage"), true);
assert.equal(roleCan("sportsDirector", "championships:manage"), false);
assert.equal(roleCan("athlete", "athlete:invitations:answer"), true);
assert.equal(roleCan("athlete", "teams:create:own-athletic"), false);

console.log("permissions tests passed");
