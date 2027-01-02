# Catches the mouse, pauses and restarts. The game itself is in Blood: see ../game.
extends Node3D

# Godot forgets a model when nobody uses it. Holding them here means that a new skeleton does
# not have to be read from the disk in the middle of a fight.
const KEEP := [
	preload("res://assets/characters/minion.glb"),
	preload("res://assets/characters/runner.glb"),
	preload("res://assets/characters/warrior.glb"),
	preload("res://assets/weapons/Skeleton_Blade.gltf"),
	preload("res://assets/weapons/Skeleton_Axe.gltf"),
]

enum Phase { REST, FIGHT, WON, LOST }

@onready var crypt: Crypt = $Crypt
@onready var hud: CanvasLayer = $Hud


func _ready() -> void:
	# Browsers get Godot's simpler renderer. It draws the moon stronger and the sky darker.
	if RenderingServer.get_current_rendering_method() == "gl_compatibility":
		$Moon.light_energy = 0.28
		$World.environment.sky.sky_material.set_shader_parameter("gain", 5.0)
	# `make demo`: the bot in bot.blood plays, and the mouse stays free.
	if "--autopilot" in OS.get_cmdline_user_args():
		crypt.autopilot = true
	if OS.has_feature("web"):
		var web: Node = preload("res://web.gd").new()
		crypt.autopilot = web.option("demo") != "no"
		add_child(web)
	if crypt.autopilot or DisplayServer.get_name() == "headless":
		return
	# Start on the "Click to play" screen.
	catch_mouse(false)


func catch_mouse(catch: bool) -> void:
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED if catch else Input.MOUSE_MODE_VISIBLE
	crypt.playing = catch
	get_tree().paused = not catch
	hud.show_pause(not catch)


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT and is_node_ready() and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		catch_mouse(false)


func _input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		if get_tree().paused:
			# A page cannot close itself.
			if not OS.has_feature("web"):
				get_tree().quit()
		elif not crypt.autopilot:
			catch_mouse(false)
	elif event is InputEventMouseButton and event.pressed and get_tree().paused:
		catch_mouse(true)
		# This click only starts the game again: it must not shoot.
		get_viewport().set_input_as_handled()
	elif event is InputEventKey and event.pressed and not event.echo:
		if event.physical_keycode == KEY_R and crypt.phase >= Phase.WON:
			crypt.restart()
			hud.reset()
		elif event.physical_keycode == KEY_F11:
			var full := DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN
			DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if full else DisplayServer.WINDOW_MODE_FULLSCREEN)
