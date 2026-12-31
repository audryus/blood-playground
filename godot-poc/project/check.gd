# Headless check: `make godot-test`. Loads the extension, runs the scene for 2.5 s of game time at
# 60 fps, and checks what Blood did. Prints CHECK PASS or CHECK FAIL.
extends SceneTree

const FRAMES := 150

var orbits: Orbits
var laps: Array = []
var seen := 0
var failures := 0


func check(what: String, actual: Variant, expected: Variant) -> void:
	var same: bool = actual == expected
	if not same:
		failures += 1
	print("%s %s = %s%s" % ["ok  " if same else "FAIL", what, actual, "" if same else ", expected %s" % [expected]])


func _initialize() -> void:
	check("Orbits is a registered class", ClassDB.class_exists("Orbits"), true)
	var main: Node = load("res://main.tscn").instantiate()
	orbits = main.get_node("Orbits")
	check("properties read from the scene", [orbits.moons, orbits.speed, orbits.radius], [4, 0.5, 48.0])
	orbits.speed = 1.0
	orbits.lap.connect(func(moon: int, n: int) -> void: laps.append([moon, n]))
	root.add_child(main)


func _process(_delta: float) -> bool:
	if seen < FRAMES:
		seen += 1
		return false
	# 2.5 s at speed 1: the inner moon laps twice; ring 2 (0.35 turns/s) has not lapped yet.
	check("lap signals from Blood", laps, [[0, 1], [0, 2]])
	check("total_laps read back", orbits.total_laps, 2)
	orbits.moons = 50
	check("setter clamps moons", orbits.moons, 12)
	orbits.reset()
	check("reset clears laps", orbits.total_laps, 0)
	print("CHECK ", "PASS" if failures == 0 else "FAIL")
	quit(0 if failures == 0 else 1)
	return true
