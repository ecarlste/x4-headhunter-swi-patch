-- The check helper's Lua (#47). Written here. Rows 11, 12's self-test (md/hh_swi_tests.xml) opens
-- the map with open_menu, but Head Hunter's map labels (MapTagger) are added only on a map UI
-- event, and MD can neither raise one nor close the map. It asks here with
--   <raise_lua_event name="'hh_swi_checks.map'" param="'event'"/>   a MapMenu UI event, as the map's
--                                                                    own buttons raise
--   <raise_lua_event name="'hh_swi_checks.map'" param="'close'"/>   closes the map, as its close
--                                                                    button does
-- Helper.getMenu and Helper.closeMenu are 8.00's own (ego_detailmonitorhelper/helper.lua).

local function log(text)
	-- DebugError is the only Lua logger that reaches debuglog.txt; these lines aren't errors
	DebugError("[hh-swi-check] self-tests: map " .. text)
end

local function onMap(_, param)
	local menu = Helper and Helper.getMenu("MapMenu")
	if param == "event" then
		AddUITriggeredEvent("MapMenu", "hh_swi_checks")
	elseif param == "close" then
		if menu and menu.shown then
			Helper.closeMenu(menu, "close")
			menu.cleanup()
			log("closed")
		else
			log("was not open")
		end
	end
end

RegisterEvent("hh_swi_checks.map", onMap)
