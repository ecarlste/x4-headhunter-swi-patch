-- Starts the showcase run's gamestart straight from the main menu, so a self-test run needs no
-- clicks (spec #42). The UI is rebuilt for every module (main menu, game), so this runs once per
-- module and acts only in the main menu. The check helper's self-tests quit X4 when they are done
-- (checks/hh_swi_checks/md/hh_swi_tests.xml). Written as x4-swi-bounty-hunter's
-- swibh_tests_autostart.lua does it: NewGame(id) and C.GetGameStartName() are what 8.00's own
-- menus use.

local ffi = require("ffi")
local C = ffi.C
ffi.cdef[[
	const char* GetGameStartName();
]]

local gamestart = "hh_swi_selftest_showcase"
local delay = 1 -- seconds in the main menu before starting, so it has finished loading
local startat
local started = false

local function log(text)
	-- DebugError is the only Lua logger that reaches debuglog.txt; these lines aren't errors
	DebugError("[hh-swi-check] autostart: " .. text)
end

local function onUpdate()
	if started or getElapsedTime() < startat then
		return
	end
	started = true
	log("starting gamestart " .. gamestart)
	NewGame(gamestart)
end

local function init()
	local module = ffi.string(C.GetGameStartName())
	if module ~= "startmenu" then
		log("module is '" .. module .. "', nothing to do")
		return
	end
	startat = getElapsedTime() + delay
	SetScript("onUpdate", onUpdate)
end

init()
