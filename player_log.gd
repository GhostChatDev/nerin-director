# Play log for Nerin Director (Godot 4). It writes ONLY on the player's own device, in user://play_logs/.
# No name, no account, no device number. Nothing is sent anywhere.
# Switch it on: Project > Project Settings > Globals > Autoload, add this file with the name PlayLog.
# Then call, where it happens in your game:
#   PlayLog.enter_room("room1")   the player comes into a room
#   PlayLog.fell()                the player falls or dies
#   PlayLog.cleared()             the room is beaten
#   PlayLog.finished()            the game is beaten
#   PlayLog.new_run()             the player starts over from the beginning
# To get a log from a friend, put a button in a menu that calls PlayLog.copy_for_the_maker().
# The friend presses it and then decides alone whether to paste the text into a message to you.
extends Node

const FOLDER := "user://play_logs"

var _run := ""
var _room := "start"
var _start := 0
var _away := 0
var _left_at := -1
var _file: FileAccess


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	new_run()


# A run is one try from the start. Its id is random and says nothing about the player.
func new_run() -> void:
	# Not Crypto: small web builds leave it out, and the whole game would stop at its start.
	var dice := RandomNumberGenerator.new()
	dice.randomize()
	_run = "%08x%04x" % [dice.randi(), dice.randi() & 0xffff]
	_room = "start"
	_file = null


func enter_room(room: String) -> void:
	_room = _plain(room)
	_write("enter")


func fell() -> void:
	_write("fall")


func cleared() -> void:
	_write("clear")


func finished() -> void:
	_write("end")


# All logs of this game as one text, also put on the clipboard. Call it only from a button the player presses.
func copy_for_the_maker() -> String:
	var all := ""
	for name in DirAccess.get_files_at(FOLDER):
		if name.ends_with(".jsonl"):
			all += FileAccess.get_file_as_string(FOLDER + "/" + name)
	DisplayServer.clipboard_set(all)
	return all


# Time in the background (a phone call, another app) is not play.
func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_PAUSED:
		_left_at = Time.get_ticks_msec()
		_write("stop")
	elif what == NOTIFICATION_APPLICATION_RESUMED and _left_at >= 0:
		_away += Time.get_ticks_msec() - _left_at
		_left_at = -1
	elif what == NOTIFICATION_WM_CLOSE_REQUEST:
		_write("stop")


func _write(event: String) -> void:
	if _file == null:
		# Nothing is written for a run that never reached a room.
		if event == "stop":
			return
		DirAccess.make_dir_recursive_absolute(FOLDER)
		_file = FileAccess.open(FOLDER + "/" + _run + ".jsonl", FileAccess.WRITE)
		if _file == null:
			return
		_start = Time.get_ticks_msec()
		_away = 0
	var seconds := snappedf((Time.get_ticks_msec() - _start - _away) / 1000.0, 0.1)
	_file.store_line(JSON.stringify({"run": _run, "room": _room, "event": event, "seconds": seconds}))
	_file.flush()


# Room names keep letters and numbers of any language, spaces, - _ and dot only, at most 40.
func _plain(text: String) -> String:
	var keep := RegEx.create_from_string("[^\\p{L}\\p{M}\\p{N} _.-]").sub(text, "", true)
	keep = RegEx.create_from_string(" +").sub(keep, " ", true).strip_edges().left(40)
	return keep if keep != "" else "room"
