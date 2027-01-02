# Headless check: `make godot-test`. Presses real keys and checks that Blood answers, then lets
# the bot play to the end. Prints CHECK PASS or CHECK FAIL.
extends SceneTree

const LIMIT := 60 * 200

var crypt: Crypt
var seen := {}
var frame := 0
var failures := 0
var start: Vector3
var bot_frame := 0


func check(what: String, good: bool, detail: Variant = "") -> void:
	if not good:
		failures += 1
	print("%s %s %s" % ["ok  " if good else "FAIL", what, detail])


func key(code: Key, down: bool) -> void:
	var event := InputEventKey.new()
	event.physical_keycode = code
	event.pressed = down
	Input.parse_input_event(event)


func button(index: MouseButton, down: bool) -> void:
	var event := InputEventMouseButton.new()
	event.button_index = index
	event.pressed = down
	Input.parse_input_event(event)


func turn(pixels: float) -> void:
	var event := InputEventMouseMotion.new()
	event.relative = Vector2(pixels, 0)
	event.screen_relative = Vector2(pixels, 0)
	Input.parse_input_event(event)


func _initialize() -> void:
	check("Crypt is a registered class", ClassDB.class_exists("Crypt"))
	var main: Node = load("res://main.tscn").instantiate()
	crypt = main.get_node("Crypt")
	crypt.playing = true
	crypt.happened.connect(func(what: String, _at: Vector3, _n: int) -> void: seen[what] = seen.get(what, 0) + 1)
	root.add_child(main)


func _process(_delta: float) -> bool:
	frame += 1
	match frame:
		5:
			start = crypt.hero_position
			key(KEY_W, true)
		25:
			check("W walks away from the camera", crypt.hero_position.z < start.z - 0.5, crypt.hero_position)
			key(KEY_W, false)
			# A quarter turn to the right, in pixels.
			turn(PI / 2.0 / crypt.sensitivity)
		27:
			start = crypt.hero_position
			key(KEY_W, true)
		45:
			check("after a turn to the right, W walks to +x", crypt.hero_position.x > start.x + 0.5, crypt.hero_position)
			key(KEY_W, false)
			button(MOUSE_BUTTON_RIGHT, true)
			button(MOUSE_BUTTON_LEFT, true)
		65:
			check("left mouse shoots", seen.get("shot", 0) == 1, seen)
			check("right mouse aims", crypt.zoom > 0.8, crypt.zoom)
			button(MOUSE_BUTTON_LEFT, false)
			button(MOUSE_BUTTON_RIGHT, false)
			key(KEY_SPACE, true)
		80:
			check("space rolls once", seen.get("roll", 0) == 1)
			key(KEY_SPACE, false)
			crypt.restart()
			check("restart begins again", crypt.shots == 0 and crypt.wave == 0)
			seen.clear()
			crypt.autopilot = true
			bot_frame = frame
	if bot_frame == 0 or (crypt.phase < 2 and frame < LIMIT):
		return false
	print("the bot played %d s: wave %d, %d kills, %d health" % [(frame - bot_frame) / 60, crypt.wave, crypt.kills, crypt.health])
	check("the bot wins", crypt.phase == 2)
	check("five waves were announced", seen.get("wave", 0) == 5, seen)
	check("every skeleton that rose was killed", seen.get("rise", 0) == crypt.kills)
	crypt.restart()
	check("restart after a full game", crypt.kills == 0 and crypt.health == 100)
	print("CHECK ", "PASS" if failures == 0 else "FAIL")
	quit(0 if failures == 0 else 1)
	return true
