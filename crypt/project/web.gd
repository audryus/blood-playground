# Only in the browser (main.gd adds it): the address, the mouse, and a window for the page check.
#   ?demo     the bot plays
#   ?speed=3  faster; the game never takes a step longer than 0.05 s, so 3 is the most at 60 Hz
#   ?check    window.crypt_state is what the game shows, for godot-web/page_check.mjs
extends Node

# A browser takes a moment to catch the mouse, and it can also say no.
const PATIENCE := 1.5

var crypt: Crypt
var waited := 0.0
var caught := false
var watched := false
var seen := {}


static func option(name: String) -> String:
	return str(JavaScriptBridge.eval("new URLSearchParams(location.search).get('%s') ?? 'no'" % name))


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	crypt = $"../Crypt"
	Engine.time_scale = clampf(option("speed").to_float(), 1.0, 3.0)
	watched = option("check") != "no"
	crypt.happened.connect(func(what: String, _at: Vector3, _n: int) -> void: seen[what] = seen.get(what, 0) + 1)


func _process(delta: float) -> void:
	if crypt.playing:
		# Esc does not reach the game: the browser takes it, and gives the mouse back.
		if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
			caught = true
		else:
			waited += delta
			if caught or waited > PATIENCE:
				get_parent().catch_mouse(false)
	else:
		caught = false
		waited = 0.0
	if watched:
		var at := crypt.hero_position
		var look := -get_viewport().get_camera_3d().global_basis.z
		JavaScriptBridge.eval("window.crypt_state = %s" % JSON.stringify({
			"running": not get_tree().paused, "x": at.x, "z": at.z, "look_x": look.x,
			"zoom": crypt.zoom, "shots": crypt.shots, "kills": crypt.kills, "health": crypt.health,
			"wave": crypt.wave, "left": crypt.left, "phase": crypt.phase, "fps": Engine.get_frames_per_second(),
			"renderer": RenderingServer.get_video_adapter_name(), "seen": seen}), true)
