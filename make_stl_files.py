# make_stl_files.py - creates the STL test files for the WellDone3D module tests
import os  # os = work with folders and files

os.makedirs("test-data", exist_ok=True)  # create the test-data folder if it doesn't exist


def write_box(path, size, skip_top=False):  # writes a box-shaped STL file (text format)
    s = size  # edge length in mm
    v = [(0, 0, 0), (s, 0, 0), (s, s, 0), (0, s, 0),  # 4 bottom corners
         (0, 0, s), (s, 0, s), (s, s, s), (0, s, s)]  # 4 top corners
    faces = [(0, 2, 1), (0, 3, 2),  # bottom (pointing down)
             (4, 5, 6), (4, 6, 7),  # top (pointing up)
             (0, 1, 5), (0, 5, 4),  # front
             (1, 2, 6), (1, 6, 5),  # right
             (2, 3, 7), (2, 7, 6),  # back
             (3, 0, 4), (3, 4, 7)]  # left
    if skip_top:  # leave the top open = a model with a hole (not watertight)
        faces = [f for i, f in enumerate(faces) if i not in (2, 3)]
    with open(path, "w") as f:  # open the file for writing
        f.write("solid box\n")  # STL header
        for a, b, c in faces:  # one triangle at a time
            f.write("  facet normal 0 0 0\n    outer loop\n")  # start of a triangle
            for i in (a, b, c):  # its 3 corners
                f.write("      vertex %s %s %s\n" % v[i])  # corner coordinates
            f.write("    endloop\n  endfacet\n")  # end of the triangle
        f.write("endsolid box\n")  # STL footer


write_box("test-data/cube_20mm.stl", 20)  # 20 x 20 x 20 mm cube = 8 cm3
write_box("test-data/cube_50mm.stl", 50)  # 50 x 50 x 50 mm cube = 125 cm3
write_box("test-data/open_box_20mm.stl", 20, skip_top=True)  # cube with the top missing

with open("test-data/not_a_model.stl", "w") as f:  # a text file pretending to be STL
    f.write("this is not a 3D model")  # content trimesh cannot read

with open("test-data/photo.jpg", "wb") as f:  # a file with the wrong extension
    f.write(b"fake image")  # content doesn't matter, only the .jpg name

with open("test-data/exactly_100MB.stl", "wb") as f:  # boundary: exactly at the limit
    f.write(b"0" * (100 * 1024 * 1024))  # 100 MB

with open("test-data/over_100MB.stl", "wb") as f:  # boundary: 1 byte over the limit
    f.write(b"0" * (100 * 1024 * 1024 + 1))  # 100 MB + 1 byte

print("Test files created in test-data/")  # confirmation in the terminal