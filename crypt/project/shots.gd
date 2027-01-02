# `make shots`: let the bot play and save pictures into ../pictures/.
extends SceneTree

const AT := [60, 330, 420, 500, 900, 1500, 2400, 3300]

var frame := 0
var main: Node


func _initialize() -> void:
	main = load("res://main.tscn").instantiate()
	main.get_node("Crypt").autopilot = true
	root.add_child(main)


func _process(_delta: float) -> bool:
	frame += 1
	if frame in AT:
		var picture := root.get_texture().get_image()
		var path := ProjectSettings.globalize_path("res://").path_join("../pictures/%04d.png" % frame)
		print(path, " ", error_string(picture.save_png(path)))
	return frame > AT.max()
