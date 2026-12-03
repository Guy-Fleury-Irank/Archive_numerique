import pymupdf, sys
p = r"D:\Personal_Knowledge\School_Work\Projects\stage academique\projets\Archive_numerique\Draft rapport de stage.pdf"
doc = pymupdf.open(p)
for n in (38, 39):
    page = doc[n-1]
    print(f"===== PAGE {n} =====")
    print(page.get_text("text").strip())
    print()
# render class diagram region on page 38
page = doc[37]
pix = page.get_pixmap(clip=pymupdf.Rect(70, 100, 542, 545), dpi=200)
out = r"D:\Personal_Knowledge\School_Work\Projects\stage academique\projets\Archive_numerique\.tmp\class-diagram.png"
pix.save(out)
print("SAVED", out, pix.width, "x", pix.height)
open(r"D:\Personal_Knowledge\School_Work\Projects\stage academique\projets\Archive_numerique\.tmp\probe.txt","w",encoding="utf-8").write("probe ok")
print("PROBE written")
